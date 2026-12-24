import { sql } from "drizzle-orm";
import type { AccessContext } from "@/modules/access/application/access";
import type {
  EncryptionService,
  TenantKeyService,
} from "@/modules/protection/application/encryption";
import type {
  SyncGrant,
  SyncRepository,
} from "@/modules/sync/application/sync";
import type {
  SyncChange,
  SyncCollection,
} from "@/modules/sync/contracts/collections";
import {
  latestPerEntity,
  type SyncChangesPage,
  type SyncEntity,
  type SyncEntityChange,
  type SyncSnapshot,
} from "@/modules/sync/contracts/protocol";
import { collectionSpecs, type StateCollection } from "./collection-specs";
import { PostgresDataKeys } from "./data-keys";
import { reportFileOf } from "./report-files";
import { loadRows } from "./state-store";
import type { TenantDatabase, TenantTransaction } from "./tenant-database";

/** Fields that stay online-only: report content is fetched on demand, never synced. */
const omitted: Partial<Record<SyncCollection, readonly string[]>> = {
  "reports.versions": ["document"],
};
/**
 * Lists sent empty. No screen shows a movement's revisions, but commands append to them, so the
 * field stays. The revisions remain stored, in the movement's own read and in the full export.
 */
const emptied: Partial<Record<SyncCollection, readonly string[]>> = {
  "ledger.entries": ["history"],
};

const idFilter = (ids: readonly string[] | undefined) =>
  ids
    ? ids.length
      ? sql` AND id IN (${sql.join(
          ids.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})`
      : sql` AND false`
    : sql``;

/** Reads entities, the cursor and the change log inside one authorized tenant transaction. */
export class PostgresSync implements SyncRepository {
  constructor(
    private readonly database: TenantDatabase,
    private readonly keys: TenantKeyService,
  ) {}
  private run<T>(
    grants: readonly SyncGrant[],
    operation: (
      tx: TenantTransaction,
      context: AccessContext,
      cipher: EncryptionService,
    ) => Promise<T>,
  ) {
    const [first, ...rest] = grants;
    if (!first) throw new Error("Sync read without a grant");
    // One snapshot for the cursor and every collection read in this transaction.
    return this.database.run(
      first.context,
      first.capability,
      (tx) =>
        operation(
          tx,
          first.context,
          this.keys.cipher(
            first.context.tenantId,
            new PostgresDataKeys(tx, first.context.tenantId),
          ),
        ),
      rest,
      { isolation: "repeatable read" },
    );
  }
  private async cursor(tx: TenantTransaction, context: AccessContext) {
    const { rows } = await tx.execute(
      sql`SELECT seq::text AS seq FROM vintilha.sync_cursors WHERE tenant_id = ${context.tenantId}::uuid`,
    );
    return rows[0] ? Number(rows[0].seq) : 0;
  }
  /** Where the tenant's change log is now: it moves with every committed change. */
  position(grant: SyncGrant) {
    return this.run([grant], (tx, context) => this.cursor(tx, context));
  }
  private async load(
    tx: TenantTransaction,
    context: AccessContext,
    cipher: EncryptionService,
    collection: SyncCollection,
    ids?: readonly string[],
  ): Promise<SyncEntity[]> {
    if (collection === "accounts.accounts") {
      const { rows } = await tx.execute(
        sql`SELECT id::text AS id, version, data FROM vintilha.accounts WHERE tenant_id = ${context.tenantId}::uuid${idFilter(ids)}`,
      );
      return rows.map((row) => ({
        ...(row.data as Record<string, unknown>),
        id: String(row.id),
        version: Number(row.version),
      }));
    }
    if (collection === "reports.files") {
      const { rows } = await tx.execute(
        sql`SELECT id, report_id, locale, status, object_id, expires_at, version FROM vintilha.report_files WHERE tenant_id = ${context.tenantId}::uuid AND template_version = 1${idFilter(ids)}`,
      );
      return rows.map((row) => ({
        ...reportFileOf(row),
        version: Number(row.version),
      }));
    }
    const rows = await loadRows(
      tx,
      cipher,
      context,
      collectionSpecs[collection as StateCollection],
      { ids },
    );
    const hidden = omitted[collection] ?? [];
    return rows.map((row) => {
      const entity = { ...row } as SyncEntity;
      for (const key of hidden) delete entity[key];
      for (const key of emptied[collection] ?? []) entity[key] = [];
      return entity;
    });
  }
  /** Attaches the current body of each changed entity; a removed one carries none. */
  private async attach(
    tx: TenantTransaction,
    context: AccessContext,
    cipher: EncryptionService,
    changes: readonly SyncChange[],
  ): Promise<SyncEntityChange[]> {
    const wanted = new Map<SyncCollection, string[]>();
    for (const change of changes)
      if (change.op === "upsert")
        wanted.set(change.collection, [
          ...(wanted.get(change.collection) ?? []),
          change.id,
        ]);
    const bodies = new Map<string, SyncEntity>();
    for (const [collection, ids] of wanted)
      for (const entity of await this.load(
        tx,
        context,
        cipher,
        collection,
        ids,
      ))
        bodies.set(`${collection}:${entity.id}`, entity);
    return changes.map((change) => {
      const entity =
        change.op === "upsert"
          ? bodies.get(`${change.collection}:${change.id}`)
          : undefined;
      return entity ? { ...change, entity } : { ...change };
    });
  }
  snapshot(
    grants: readonly SyncGrant[],
    collections: readonly SyncCollection[],
  ): Promise<SyncSnapshot> {
    return this.run(grants, async (tx, context, cipher) => {
      const cursor = await this.cursor(tx, context);
      const result: SyncSnapshot["collections"] = {};
      for (const collection of collections)
        result[collection] = await this.load(tx, context, cipher, collection);
      return { cursor, collections: result };
    });
  }
  changes(
    grants: readonly SyncGrant[],
    readable: ReadonlySet<SyncCollection>,
    since: number,
    limit: number,
  ): Promise<SyncChangesPage> {
    return this.run(grants, async (tx, context, cipher) => {
      const cursor = await this.cursor(tx, context);
      const oldest = await tx.execute(
        sql`SELECT min(seq)::text AS seq FROM vintilha.sync_changes WHERE tenant_id = ${context.tenantId}::uuid`,
      );
      const first = oldest.rows[0]?.seq ? Number(oldest.rows[0].seq) : null;
      // A cursor from the future or older than the retained log cannot be continued.
      // A cursor from the future, or one older than the retained log (also when compaction left
      // nothing for this tenant), cannot be continued.
      if (
        since > cursor ||
        (since < cursor && (first === null || since < first - 1))
      )
        return { reset: true };
      const { rows } = await tx.execute(
        sql`SELECT seq::text AS seq, collection, entity_id::text AS id, version, op FROM vintilha.sync_changes WHERE tenant_id = ${context.tenantId}::uuid AND seq > ${since} ORDER BY seq LIMIT ${limit + 1}`,
      );
      const page = rows.slice(0, limit);
      const changes = latestPerEntity(
        page.map((row) => ({
          collection: row.collection as SyncCollection,
          id: String(row.id),
          version: Number(row.version),
          op: row.op as SyncChange["op"],
        })),
      ).filter((change) => readable.has(change.collection));
      return {
        cursor: page.length ? Number(page.at(-1)!.seq) : since,
        hasMore: rows.length > limit,
        changes: await this.attach(tx, context, cipher, changes),
      };
    });
  }
  entities(
    grants: readonly SyncGrant[],
    readable: ReadonlySet<SyncCollection>,
    changes: readonly SyncChange[],
  ): Promise<SyncEntityChange[]> {
    return this.run(grants, (tx, context, cipher) =>
      this.attach(
        tx,
        context,
        cipher,
        latestPerEntity(changes).filter((change) =>
          readable.has(change.collection),
        ),
      ),
    );
  }
}

import { isDeepStrictEqual } from "node:util";
import { sql, type SQL } from "drizzle-orm";
import type {
  AccessContext,
  AccountCapability,
} from "@/modules/access/application/access";
import { ApplicationFailure } from "@/modules/access/application/access";
import {
  ProtectionFailure,
  type EncryptionService,
  type TenantKeyService,
} from "@/modules/protection/application/encryption";
import { PostgresDataKeys } from "./data-keys";
import {
  recordSyncChange,
  type TenantDatabase,
  type TenantTransaction as Tx,
} from "./tenant-database";
import { syncCollectionOf } from "./sync-collections";
import { isClientId } from "./client-ids";
import type { CollectionSpec } from "./collection-specs";
import { privateRuntimeAllowed } from "@/bootstrap/private-runtime";

export interface Versioned {
  id: string;
  version: number;
}
export type { CollectionSpec } from "./collection-specs";
export type StateSpec<S> = { [K in keyof S]: CollectionSpec };
export interface ReadOptions {
  /** Inclusive ISO dates. Only collections declaring `range` are filtered. */
  range?: { from?: string; to?: string };
  /** Lazy collections to load on a plain read (heavy or rarely needed ones). */
  include?: readonly string[];
}
/** Restricts a collection read to these entity ids (entity sync). */
export interface RowFilter {
  range?: ReadOptions["range"];
  ids?: readonly string[];
  /** Only tombstones, whose `deletedAt` comes in the body. For undoing a removal. */
  removed?: boolean;
  /** Only rows whose readable field has this value. */
  where?: { field: string; value: string };
  /** Condition over the table's readable columns, written by an adapter. */
  matching?: SQL;
}
/** What a change loads of each collection; one left out is neither read nor written. */
export type LoadPlan<S> = { [K in keyof S]?: "all" | RowFilter };
/** Tombstones a change may bring back, by collection. */
export type RemovedFilter<S> = {
  [K in keyof S]?: Pick<RowFilter, "ids" | "where">;
};
const identifier = /^[a-z_]{1,63}$/;
const isoDay = /^\d{4}-\d{2}-\d{2}$/;

const sealScope = (
  context: AccessContext,
  spec: CollectionSpec,
  id: string,
  version: number,
) => ({
  tenantId: context.tenantId,
  entityId: id,
  version,
  purpose: spec.purpose,
});

interface NewRow {
  id: string;
  version: number;
  data: unknown;
  secret: string | null;
  parent: string | null;
}
/** New rows go together in one statement, up to this many rows or characters. */
const insertedRows = 500;
const insertedBytes = 4 * 1024 * 1024;
async function insertRows(
  tx: Tx,
  context: AccessContext,
  spec: CollectionSpec,
  rows: readonly NewRow[],
) {
  const sealed = !!spec.secret?.length;
  const parent = spec.parent && sql.identifier(spec.parent.column);
  await tx.execute(
    sql`INSERT INTO vintilha.${sql.identifier(spec.table)} (tenant_id, id, version, data${sealed ? sql`, secret` : sql``}${parent ? sql`, ${parent}` : sql``}) SELECT ${context.tenantId}::uuid, r.id, r.version, r.data${sealed ? sql`, r.secret` : sql``}${parent ? sql`, r.parent` : sql``} FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(id uuid, version integer, data jsonb, secret text, parent uuid)`,
  );
}

/** One sealed part; the largest plaintext a tenant cipher accepts is 1 MiB. */
const partBytes = 1024 * 1024;
/** A list of envelopes, for a value larger than one part (an import of thousands of lines). */
const partsPrefix = '{"parts":[';
/** Position and total are authenticated, so a part cannot be dropped, repeated or reordered. */
const partScope = (
  scope: ReturnType<typeof sealScope>,
  index: number,
  total: number,
) => ({ ...scope, purpose: `${scope.purpose}-part-${index + 1}-of-${total}` });

async function sealSecret(
  cipher: EncryptionService,
  scope: ReturnType<typeof sealScope>,
  secret: Record<string, unknown>,
) {
  const plain = Buffer.from(JSON.stringify(secret));
  if (plain.byteLength <= partBytes) return cipher.seal(scope, plain);
  const total = Math.ceil(plain.byteLength / partBytes);
  const parts: string[] = [];
  for (let index = 0; index < total; index++)
    parts.push(
      await cipher.seal(
        partScope(scope, index, total),
        plain.subarray(index * partBytes, (index + 1) * partBytes),
      ),
    );
  return JSON.stringify({ parts });
}
async function openSecret(
  cipher: EncryptionService,
  scope: ReturnType<typeof sealScope>,
  sealed: string,
) {
  if (!sealed.startsWith(partsPrefix)) return cipher.open(scope, sealed);
  let parts: unknown;
  try {
    ({ parts } = JSON.parse(sealed) as { parts: unknown });
  } catch {
    throw new ProtectionFailure("integrity");
  }
  if (!Array.isArray(parts) || parts.length < 2)
    throw new ProtectionFailure("integrity");
  return Buffer.concat(
    await Promise.all(
      parts.map((part, index) =>
        cipher.open(partScope(scope, index, parts.length), String(part)),
      ),
    ),
  );
}

/**
 * Reads the live rows of one collection, opening their sealed values. Shared by the state store
 * and entity sync, so both see exactly the same entity body.
 */
export async function loadRows(
  tx: Tx,
  cipher: EncryptionService,
  context: AccessContext,
  spec: CollectionSpec,
  options?: RowFilter,
): Promise<Versioned[]> {
  const parentColumn = spec.parent
    ? sql`, ${sql.identifier(spec.parent.column)}::text AS parent`
    : sql``;
  const secretColumn = spec.secret?.length ? sql`, secret` : sql``;
  const filters: SQL[] = [sql`tenant_id = ${context.tenantId}::uuid`];
  if (options?.removed && !spec.softDelete)
    throw new Error("Collection keeps no tombstones");
  if (spec.softDelete)
    filters.push(
      options?.removed
        ? sql`data->>'deletedAt' IS NOT NULL`
        : sql`data->>'deletedAt' IS NULL`,
    );
  if (options?.where)
    filters.push(
      sql`data->>${options.where.field}::text = ${options.where.value}`,
    );
  if (options?.matching) filters.push(sql`(${options.matching})`);
  if (options?.ids)
    filters.push(
      options.ids.length
        ? sql`id IN (${sql.join(
            options.ids.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})`
        : sql`false`,
    );
  const range = options?.range;
  if (spec.range && range && (range.from || range.to)) {
    if (
      (range.from && !isoDay.test(range.from)) ||
      (range.to && !isoDay.test(range.to))
    )
      throw new ApplicationFailure("invalid");
    const inside = (column: string) => {
      const id = sql.identifier(column);
      return sql`(${range.from ? sql`${id} >= ${range.from}` : sql`true`} AND ${range.to ? sql`${id} <= ${range.to}` : sql`true`})`;
    };
    // An entry is relevant when any of its dates falls inside the window.
    filters.push(sql`(${inside(spec.range[0])} OR ${inside(spec.range[1])})`);
  }
  const { rows } = await tx.execute(
    sql`SELECT id::text AS id, version, data${secretColumn}${parentColumn} FROM vintilha.${sql.identifier(spec.table)} WHERE ${sql.join(filters, sql` AND `)}`,
  );
  return Promise.all(
    rows.map(async (row) => {
      const id = String(row.id),
        version = Number(row.version);
      // Key or database failures propagate as they are; only malformed content is "integrity".
      const sealed = row.secret
        ? await openSecret(
            cipher,
            sealScope(context, spec, id, version),
            String(row.secret),
          )
        : null;
      try {
        const secret = sealed
          ? (JSON.parse(Buffer.from(sealed).toString("utf8")) as Record<
              string,
              unknown
            >)
          : {};
        const body = {
          ...(row.data as Record<string, unknown>),
          ...secret,
        };
        if (
          spec.parent &&
          String(body[spec.parent.field]) !== String(row.parent)
        )
          throw new ProtectionFailure("integrity");
        return { ...body, id, version } as Versioned;
      } catch (error) {
        if (error instanceof ProtectionFailure) throw error;
        throw new ProtectionFailure("integrity");
      }
    }),
  );
}

export class PostgresStateStore<S extends { [K in keyof S]: Versioned[] }> {
  constructor(
    private readonly database: TenantDatabase,
    private readonly keys: TenantKeyService,
    private readonly spec: StateSpec<S>,
    private readonly capabilities: {
      read: AccountCapability;
      write: AccountCapability;
    },
    private readonly lock: string,
  ) {
    if (!privateRuntimeAllowed(process.env))
      throw new Error("Synthetic persistence disabled in production");
    for (const item of Object.values(spec) as CollectionSpec[]) {
      if (
        !identifier.test(item.table) ||
        (item.parent && !identifier.test(item.parent.column)) ||
        (item.range && item.range.some((column) => !identifier.test(column)))
      )
        throw new Error("Invalid collection specification");
      // Throws for a table missing from the sync map, so no write can escape the change log.
      syncCollectionOf(item.table);
    }
  }
  /** Key lookups run in this tenant-scoped transaction; cached DEKs need no query or KMS call. */
  private cipher(tx: Tx, context: AccessContext) {
    return this.keys.cipher(
      context.tenantId,
      new PostgresDataKeys(tx, context.tenantId),
    );
  }
  private async load(
    tx: Tx,
    cipher: EncryptionService,
    context: AccessContext,
    options: ReadOptions | undefined,
    includeLazy: boolean,
  ): Promise<S> {
    const state: Record<string, Versioned[]> = {};
    for (const [key, spec] of Object.entries(this.spec) as [
      string,
      CollectionSpec,
    ][])
      state[key] =
        spec.lazy && !includeLazy && !options?.include?.includes(key)
          ? []
          : await loadRows(tx, cipher, context, spec, options);
    return state as unknown as S;
  }
  private async loadPlanned(
    tx: Tx,
    cipher: EncryptionService,
    context: AccessContext,
    plan: LoadPlan<S>,
  ): Promise<S> {
    const state: Partial<Record<keyof S, Versioned[]>> = {};
    for (const [key, spec] of Object.entries(this.spec) as [
      keyof S,
      CollectionSpec,
    ][]) {
      const wanted = plan[key];
      if (wanted)
        state[key] = await loadRows(
          tx,
          cipher,
          context,
          spec,
          wanted === "all" ? undefined : wanted,
        );
    }
    return state as S;
  }
  async read(context: AccessContext, options?: ReadOptions): Promise<S> {
    return this.database.run(context, this.capabilities.read, (tx) =>
      this.load(tx, this.cipher(tx, context), context, options, false),
    );
  }
  /** Splits an item into its readable part and its financial part. */
  private split(spec: CollectionSpec, item: Versioned) {
    const { id, version, ...rest } = item;
    void id;
    void version;
    const secret: Record<string, unknown> = {};
    for (const key of spec.secret ?? [])
      if (key in rest) {
        secret[key] = (rest as Record<string, unknown>)[key];
        delete (rest as Record<string, unknown>)[key];
      }
    return { data: rest, secret };
  }
  async change<T>(
    context: AccessContext,
    change: (state: S, removed: Partial<S>, tx: Tx) => T | Promise<T>,
    removed?: RemovedFilter<S>,
    plan?: LoadPlan<S>,
  ): Promise<T> {
    return this.database.run(context, this.capabilities.write, (tx) =>
      this.changeIn(tx, context, change, removed, plan),
    );
  }
  /**
   * Adapter composition only: caller authorizes all capabilities on this same transaction.
   * `removed` also hands `change` those tombstones; one it puts back in the state is revived.
   * With a `plan`, `change` receives only the planned collections and rows. Rows it did not
   * receive stay as they are: only what was loaded can be updated or removed.
   */
  async changeIn<T>(
    tx: Tx,
    context: AccessContext,
    change: (state: S, removed: Partial<S>, tx: Tx) => T | Promise<T>,
    removed: RemovedFilter<S> = {},
    plan?: LoadPlan<S>,
  ): Promise<T> {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.tenantId}:${this.lock}`}, 0))`,
    );
    const cipher = this.cipher(tx, context);
    const state = plan
      ? await this.loadPlanned(tx, cipher, context, plan)
      : await this.load(tx, cipher, context, undefined, true);
    const next = structuredClone(state);
    const tombstones: Partial<Record<keyof S, Versioned[]>> = {};
    for (const [key, filter] of Object.entries(removed) as [
      keyof S,
      RowFilter,
    ][])
      tombstones[key] = await loadRows(tx, cipher, context, this.spec[key], {
        ...filter,
        removed: true,
      });
    const result = await change(
      next,
      structuredClone(tombstones) as Partial<S>,
      tx,
    );
    for (const [key, spec] of Object.entries(this.spec) as [
      keyof S & string,
      CollectionSpec,
    ][]) {
      if (plan && !plan[key]) continue;
      const collection = syncCollectionOf(spec.table);
      const before = new Map(
        (state[key] as Versioned[]).map((item) => [item.id, item]),
      );
      const gone = new Map(
        (tombstones[key] ?? []).map((item) => [item.id, item]),
      );
      const after = next[key] as Versioned[];
      const kept = new Set(after.map((item) => item.id));
      // An id the client generated must name a new entity: never one listed twice, an existing
      // one, or a removed one (tombstones are not loaded, so they are checked in the table).
      const clientNew = after.filter(
        (item) =>
          !before.has(item.id) && !gone.has(item.id) && isClientId(item.id),
      );
      if (
        kept.size !== after.length &&
        after.some(
          (item, index) =>
            isClientId(item.id) &&
            after.findIndex((other) => other.id === item.id) !== index,
        )
      )
        throw new ApplicationFailure(
          "conflict",
          collection
            ? { collection, id: after.find((i) => isClientId(i.id))!.id }
            : undefined,
        );
      if (clientNew.length) {
        const { rows } = await tx.execute(
          sql`SELECT id::text AS id FROM vintilha.${sql.identifier(spec.table)} WHERE tenant_id = ${context.tenantId}::uuid AND id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(clientNew.map((item) => item.id))}::jsonb))`,
        );
        const taken = new Set(rows.map((row) => String(row.id)));
        const item = clientNew.find(({ id }) => taken.has(id.toLowerCase()));
        if (item)
          throw new ApplicationFailure(
            "conflict",
            collection ? { collection, id: item.id } : undefined,
          );
      }
      for (const id of before.keys()) {
        if (kept.has(id)) continue;
        if (!spec.softDelete) throw new ApplicationFailure("invalid");
        // The envelope is bound to this row version, so it stays readable for audit. The row keeps
        // its version; the removal is ordered in the change log as the next version.
        await tx.execute(
          sql`UPDATE vintilha.${sql.identifier(spec.table)} SET data = data || jsonb_build_object('deletedAt', now()) WHERE tenant_id = ${context.tenantId}::uuid AND id = ${id}::uuid`,
        );
        if (collection)
          recordSyncChange(tx, {
            collection,
            id,
            version: before.get(id)!.version + 1,
            op: "delete",
          });
      }
      const fingerprint = (item: Versioned) => {
        const { data, secret } = this.split(spec, structuredClone(item));
        // Key order is not data: jsonb reorders keys, so comparing it would rewrite and version
        // every row of the collection on any write and break optimistic locking.
        return JSON.stringify([data, secret], (_, value: unknown) =>
          value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(
                Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)),
              )
            : value,
        );
      };
      let created: NewRow[] = [];
      let size = 0;
      const flush = async () => {
        if (!created.length) return;
        await insertRows(tx, context, spec, created);
        created = [];
        size = 0;
      };
      for (const item of after) {
        const revived = before.has(item.id) ? undefined : gone.get(item.id);
        const previous = before.get(item.id) ?? revived;
        if (
          previous &&
          !revived &&
          // Most rows are untouched, and comparing them as they are is far cheaper.
          (isDeepStrictEqual(previous, item) ||
            fingerprint(previous) === fingerprint(item))
        ) {
          item.version = previous.version;
          continue;
        }
        // The removal was logged as the next version, so a revived row has to come after it.
        const version = (previous?.version ?? 0) + (revived ? 2 : 1);
        const { data, secret } = this.split(spec, structuredClone(item));
        if (revived) delete (data as Record<string, unknown>).deletedAt;
        const hasSecret = Object.keys(secret).length > 0;
        if (hasSecret && !spec.secret?.length)
          throw new Error("Collection has no secret column");
        const envelope = hasSecret
          ? await sealSecret(
              cipher,
              sealScope(context, spec, item.id, version),
              secret,
            )
          : null;
        const json = JSON.stringify(data);
        if (!previous) {
          const parent = spec.parent
            ? String(
                (item as unknown as Record<string, unknown>)[spec.parent.field],
              )
            : null;
          created.push({
            id: item.id,
            version,
            data,
            secret: envelope,
            parent,
          });
          size += json.length + (envelope?.length ?? 0);
          if (created.length === insertedRows || size > insertedBytes)
            await flush();
        } else {
          const { rows } = await tx.execute(
            sql`UPDATE vintilha.${sql.identifier(spec.table)} SET version = ${version}, data = ${json}::jsonb${spec.secret?.length ? sql`, secret = ${envelope}` : sql``} WHERE tenant_id = ${context.tenantId}::uuid AND id = ${item.id}::uuid AND version = ${previous.version}${revived ? sql` AND data->>'deletedAt' IS NOT NULL` : sql``} RETURNING id`,
          );
          if (rows.length !== 1)
            throw new ApplicationFailure(
              "conflict",
              collection ? { collection, id: item.id } : undefined,
            );
        }
        item.version = version;
        if (collection)
          recordSyncChange(tx, {
            collection,
            id: item.id,
            version,
            op: "upsert",
          });
      }
      await flush();
    }
    return result;
  }
}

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
import { privateRuntimeAllowed } from "@/bootstrap/private-runtime";

export interface Versioned {
  id: string;
  version: number;
}
/**
 * Physical shape of one collection. Readable fields live in `data` (jsonb) so SQL can filter them;
 * only the listed financial `secret` keys are sealed in the AES-GCM `secret` envelope, under the
 * tenant's data key (one DEK per tenant and version, resolved once per read/change transaction).
 */
export interface CollectionSpec {
  /** Table in the `vintilha` schema. Names are fixed constants, never user input. */
  table: string;
  /** AAD purpose; distinct per collection so ciphertext cannot be moved between them. */
  purpose: string;
  /** Top-level item keys that hold financial values. Empty: the table has no `secret` column. */
  secret?: readonly string[];
  /** Optional opaque parent reference that exists only for relational integrity. */
  parent?: { column: string; field: string };
  /** Skip on plain reads; loaded only inside `change` (idempotency records). */
  lazy?: boolean;
  /** Generated text date columns used to pre-filter reads without decrypting anything. */
  range?: readonly [string, string];
  /**
   * Removing an item from the collection writes a tombstone (`deletedAt` in `data`) instead of
   * failing. Tombstoned rows are never loaded again; runtime roles have no DELETE, so nothing is
   * physically erased and relational references stay valid.
   */
  softDelete?: boolean;
}
export type StateSpec<S> = { [K in keyof S]: CollectionSpec };
export interface ReadOptions {
  /** Inclusive ISO dates. Only collections declaring `range` are filtered. */
  range?: { from?: string; to?: string };
  /** Lazy collections to load on a plain read (heavy or rarely needed ones). */
  include?: readonly string[];
}
const identifier = /^[a-z_]{1,63}$/;
const isoDay = /^\d{4}-\d{2}-\d{2}$/;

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
  private scope(
    context: AccessContext,
    spec: CollectionSpec,
    id: string,
    version: number,
  ) {
    return {
      tenantId: context.tenantId,
      entityId: id,
      version,
      purpose: spec.purpose,
    };
  }
  /** Key lookups run in this tenant-scoped transaction; cached DEKs need no query or KMS call. */
  private cipher(tx: Tx, context: AccessContext) {
    return this.keys.cipher(
      context.tenantId,
      new PostgresDataKeys(tx, context.tenantId),
    );
  }
  private async loadCollection(
    tx: Tx,
    cipher: EncryptionService,
    context: AccessContext,
    spec: CollectionSpec,
    options?: ReadOptions,
  ): Promise<Versioned[]> {
    const parentColumn = spec.parent
      ? sql`, ${sql.identifier(spec.parent.column)}::text AS parent`
      : sql``;
    const secretColumn = spec.secret?.length ? sql`, secret` : sql``;
    const filters: SQL[] = [sql`tenant_id = ${context.tenantId}::uuid`];
    if (spec.softDelete) filters.push(sql`data->>'deletedAt' IS NULL`);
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
          ? await cipher.open(
              this.scope(context, spec, id, version),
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
          : await this.loadCollection(tx, cipher, context, spec, options);
    return state as unknown as S;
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
  async change<T>(context: AccessContext, change: (state: S) => T): Promise<T> {
    return this.database.run(context, this.capabilities.write, (tx) =>
      this.changeIn(tx, context, change),
    );
  }
  /** Adapter composition only: caller authorizes all capabilities on this same transaction. */
  async changeIn<T>(
    tx: Tx,
    context: AccessContext,
    change: (state: S) => T | Promise<T>,
  ): Promise<T> {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.tenantId}:${this.lock}`}, 0))`,
    );
    const cipher = this.cipher(tx, context);
    const state = await this.load(tx, cipher, context, undefined, true);
    const next = structuredClone(state);
    const result = await change(next);
    for (const [key, spec] of Object.entries(this.spec) as [
      keyof S & string,
      CollectionSpec,
    ][]) {
      const collection = syncCollectionOf(spec.table);
      const before = new Map(
        (state[key] as Versioned[]).map((item) => [item.id, item]),
      );
      const after = next[key] as Versioned[];
      const kept = new Set(after.map((item) => item.id));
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
      for (const item of after) {
        const previous = before.get(item.id);
        if (previous && fingerprint(previous) === fingerprint(item)) {
          item.version = previous.version;
          continue;
        }
        const version = (previous?.version ?? 0) + 1;
        const { data, secret } = this.split(spec, structuredClone(item));
        const hasSecret = Object.keys(secret).length > 0;
        if (hasSecret && !spec.secret?.length)
          throw new Error("Collection has no secret column");
        const envelope = hasSecret
          ? await cipher.seal(
              this.scope(context, spec, item.id, version),
              Buffer.from(JSON.stringify(secret)),
            )
          : null;
        const json = JSON.stringify(data);
        if (!previous) {
          const parent = spec.parent
            ? String(
                (item as unknown as Record<string, unknown>)[spec.parent.field],
              )
            : null;
          await tx.execute(
            sql`INSERT INTO vintilha.${sql.identifier(spec.table)} (tenant_id, id, version, data${spec.secret?.length ? sql`, secret` : sql``}${spec.parent ? sql`, ${sql.identifier(spec.parent.column)}` : sql``}) VALUES (${context.tenantId}::uuid, ${item.id}::uuid, ${version}, ${json}::jsonb${spec.secret?.length ? sql`, ${envelope}` : sql``}${parent ? sql`, ${parent}::uuid` : sql``})`,
          );
        } else {
          const { rows } = await tx.execute(
            sql`UPDATE vintilha.${sql.identifier(spec.table)} SET version = ${version}, data = ${json}::jsonb${spec.secret?.length ? sql`, secret = ${envelope}` : sql``} WHERE tenant_id = ${context.tenantId}::uuid AND id = ${item.id}::uuid AND version = ${previous.version} RETURNING id`,
          );
          if (rows.length !== 1) throw new ApplicationFailure("conflict");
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
    }
    return result;
  }
}

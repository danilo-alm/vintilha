import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import type { Pool } from "pg";
import { z } from "zod";
import {
  ApplicationFailure,
  isApplicationFailure,
  type AccessContext,
  type AccountCapability,
  type ContextAuthorization,
} from "@/modules/access/application/access";
import { ProtectionFailure } from "@/modules/protection/application/encryption";
import type { SyncChange } from "@/modules/sync/contracts/collections";
import { reportCommit } from "./committed-changes";

type Transaction = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];
/** A transaction already scoped to one authorized tenant (RLS context set). */
export type TenantTransaction = Transaction;

/** Entities changed by each open tenant transaction, keyed by collection and id. */
const collectors = new WeakMap<Transaction, Map<string, SyncChange>>();

/**
 * Records that an entity changed in this transaction. Repeated changes to the same entity keep
 * only the last version. The log is written once, at commit, by `TenantDatabase.run`.
 */
export function recordSyncChange(tx: TenantTransaction, change: SyncChange) {
  const collector = collectors.get(tx);
  if (!collector) throw new Error("Write outside a tenant transaction");
  collector.set(`${change.collection}:${change.id}`, change);
}

/**
 * Allocates the tenant cursor once, after every module lock of the transaction, then appends the
 * changes. The cursor row lock serializes commits of one tenant, so a reader never sees a later
 * `seq` before an earlier one is committed.
 */
async function writeSyncChanges(
  tx: Transaction,
  tenantId: string,
  changes: readonly SyncChange[],
) {
  const { rows } = await tx.execute(
    sql`INSERT INTO vintilha.sync_cursors (tenant_id, seq) VALUES (${tenantId}::uuid, ${changes.length}) ON CONFLICT (tenant_id) DO UPDATE SET seq = vintilha.sync_cursors.seq + EXCLUDED.seq RETURNING seq::text AS seq`,
  );
  const last = Number(rows[0]!.seq);
  const first = BigInt(last) - BigInt(changes.length) + 1n;
  const records = changes.map((change, index) => ({
    collection: change.collection,
    id: change.id,
    version: change.version,
    op: change.op,
    seq: (first + BigInt(index)).toString(),
  }));
  await tx.execute(
    sql`INSERT INTO vintilha.sync_changes (tenant_id, seq, collection, entity_id, version, op) SELECT ${tenantId}::uuid, c.seq::bigint, c.collection, c.id::uuid, c.version, c.op FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS c(collection text, id text, version integer, op text, seq text)`,
  );
  return last;
}

/** No instance is exported to a page or HTTP entrypoint without an identity adapter. */
export class TenantDatabase {
  private readonly db: NodePgDatabase;
  constructor(
    pool: Pool,
    private readonly authorization: ContextAuthorization,
    private readonly holdAuthorization?: (
      tx: TenantTransaction,
      context: AccessContext,
    ) => Promise<void>,
  ) {
    this.db = drizzle(pool);
  }
  async run<T>(
    context: AccessContext,
    capability: AccountCapability,
    operation: (tx: Transaction) => Promise<T>,
    additional: readonly {
      context: AccessContext;
      capability: AccountCapability;
    }[] = [],
    options: { isolation?: "repeatable read" } = {},
  ): Promise<T> {
    if (
      !z.string().uuid().safeParse(context.tenantId).success ||
      !z.string().uuid().safeParse(context.actorId).success
    )
      throw new ApplicationFailure("forbidden");
    const grants = [{ context, capability }, ...additional];
    for (const grant of grants) {
      if (
        grant.context.tenantId !== context.tenantId ||
        grant.context.actorId !== context.actorId
      )
        throw new ApplicationFailure("forbidden");
      await this.authorization.verify(grant.context, grant.capability, {
        fresh: false,
      });
    }
    const committed: { changes: SyncChange[]; cursor: number }[] = [];
    try {
      const result = await this.db.transaction(
        async (tx) => {
          // Recheck on the actual pooled connection; do not trust a startup-only probe.
          const role = await tx.execute(sql`
          SELECT (current_user = session_user
            AND NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreaterole
            AND NOT r.rolcreatedb AND NOT r.rolreplication
            AND NOT EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid)
            AND NOT EXISTS (
              SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname IN ('vintilha', 'vintilha_identity', 'vintilha_migrations', 'vintilha_queue', 'vintilha_jobs') AND c.relowner = r.oid
            )
            AND NOT EXISTS (
              SELECT 1 FROM pg_namespace n
              WHERE n.nspname IN ('vintilha', 'vintilha_identity', 'vintilha_migrations', 'vintilha_queue', 'vintilha_jobs') AND n.nspowner = r.oid
            )
            AND NOT has_schema_privilege(current_user, 'vintilha', 'CREATE')
            AND NOT has_database_privilege(current_user, current_database(), 'CREATE')
            AND NOT has_table_privilege(current_user, 'vintilha.accounts', 'TRUNCATE')
          ) AS safe FROM pg_roles r WHERE r.rolname = current_user
        `);
          if (role.rows[0]?.safe !== true)
            throw new ApplicationFailure("forbidden");
          await this.holdAuthorization?.(tx, context);
          await tx.execute(
            sql`SELECT set_config('vintilha.tenant_id', ${context.tenantId}, true)`,
          );
          const owner = await tx.execute(
            sql`SELECT id FROM vintilha.tenants WHERE id = ${context.tenantId}::uuid AND owner_user_id = ${context.actorId}::uuid`,
          );
          if (owner.rows.length !== 1)
            throw new ApplicationFailure("forbidden");
          const collector = new Map<string, SyncChange>();
          collectors.set(tx, collector);
          const result = await operation(tx);
          // Anything that may have written is checked again right before the commit.
          const fresh =
            collector.size > 0 ||
            grants.some((grant) => !grant.capability.endsWith(":read"));
          for (const grant of grants)
            await this.authorization.verify(grant.context, grant.capability, {
              fresh,
            });
          if (collector.size) {
            const changes = [...collector.values()];
            const cursor = await writeSyncChanges(
              tx,
              context.tenantId,
              changes,
            );
            committed.push({ changes, cursor });
          }
          return result;
        },
        options.isolation ? { isolationLevel: options.isolation } : undefined,
      );
      // Reported only after the commit: a rolled-back transaction never reaches a response.
      for (const { changes, cursor } of committed)
        reportCommit(changes, cursor);
      return result;
    } catch (error) {
      if (isApplicationFailure(error) || error instanceof ProtectionFailure)
        throw error;
      // pg/Drizzle errors may include SQL parameters. Never propagate their cause.
      throw new Error("Persistence unavailable");
    }
  }
}

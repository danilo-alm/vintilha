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

type Transaction = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];
/** A transaction already scoped to one authorized tenant (RLS context set). */
export type TenantTransaction = Transaction;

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
      await this.authorization.verify(grant.context, grant.capability);
    }
    try {
      return await this.db.transaction(async (tx) => {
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
        if (owner.rows.length !== 1) throw new ApplicationFailure("forbidden");
        const result = await operation(tx);
        for (const grant of grants)
          await this.authorization.verify(grant.context, grant.capability);
        return result;
      });
    } catch (error) {
      if (isApplicationFailure(error) || error instanceof ProtectionFailure)
        throw error;
      // pg/Drizzle errors may include SQL parameters. Never propagate their cause.
      throw new Error("Persistence unavailable");
    }
  }
}

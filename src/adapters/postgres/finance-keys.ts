import { sql } from "drizzle-orm";
import { z } from "zod";
import type { AccessContext } from "@/modules/access/application/access";
import type {
  FinanceKeyStore,
  StoredFinanceKeys,
} from "@/modules/open-finance/ports";
import {
  ProtectionFailure,
  type TenantKeyService,
} from "@/modules/protection/application/encryption";
import { PostgresDataKeys } from "./data-keys";
import type { TenantDatabase, TenantTransaction } from "./tenant-database";

const sealed = z
  .object({ clientId: z.string().min(1), clientSecret: z.string().min(1) })
  .strict();
const instant = (value: unknown) =>
  (value instanceof Date ? value : new Date(String(value))).toISOString();

/**
 * The person's own Pluggy keys, sealed with the data key of their space like every private value.
 * Outside the state store because removing them has to erase the envelope, not leave a tombstone.
 */
export class PostgresFinanceKeys implements FinanceKeyStore {
  constructor(
    private readonly database: TenantDatabase,
    private readonly keys: TenantKeyService,
  ) {}
  private cipher(tx: TenantTransaction, { tenantId }: AccessContext) {
    return this.keys.cipher(tenantId, new PostgresDataKeys(tx, tenantId));
  }
  private scope({ tenantId }: AccessContext, version: number) {
    return {
      tenantId,
      entityId: tenantId,
      version,
      purpose: "open-finance-keys-v1",
    };
  }
  async status(context: AccessContext) {
    return this.database.run(context, "accounts:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT hint, saved_at, refused_at FROM vintilha.open_finance_keys WHERE tenant_id = ${context.tenantId}::uuid`,
      );
      const row = rows[0];
      return row
        ? {
            hint: String(row.hint),
            savedAt: instant(row.saved_at),
            refusedAt: row.refused_at ? instant(row.refused_at) : null,
          }
        : null;
    });
  }
  async read(context: AccessContext): Promise<StoredFinanceKeys | null> {
    return this.database.run(context, "accounts:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT version, hint, saved_at, refused_at, secret FROM vintilha.open_finance_keys WHERE tenant_id = ${context.tenantId}::uuid`,
      );
      const row = rows[0];
      if (!row) return null;
      const opened = await this.cipher(tx, context).open(
        this.scope(context, Number(row.version)),
        String(row.secret),
      );
      let content: unknown;
      try {
        content = JSON.parse(Buffer.from(opened).toString("utf8"));
      } catch {
        throw new ProtectionFailure("integrity");
      }
      const parsed = sealed.safeParse(content);
      if (!parsed.success) throw new ProtectionFailure("integrity");
      return {
        ...parsed.data,
        hint: String(row.hint),
        savedAt: instant(row.saved_at),
        refusedAt: row.refused_at ? instant(row.refused_at) : null,
      };
    });
  }
  async save(
    context: AccessContext,
    { clientId, clientSecret, hint, savedAt, refusedAt }: StoredFinanceKeys,
  ) {
    await this.database.run(context, "accounts:write", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT version FROM vintilha.open_finance_keys WHERE tenant_id = ${context.tenantId}::uuid FOR UPDATE`,
      );
      const version = Number(rows[0]?.version ?? 0) + 1;
      const secret = await this.cipher(tx, context).seal(
        this.scope(context, version),
        Buffer.from(JSON.stringify({ clientId, clientSecret })),
      );
      await tx.execute(
        sql`INSERT INTO vintilha.open_finance_keys(tenant_id, version, hint, saved_at, refused_at, secret)
          VALUES(${context.tenantId}::uuid, ${version}, ${hint}, ${savedAt}::timestamptz, ${refusedAt}::timestamptz, ${secret})
          ON CONFLICT(tenant_id) DO UPDATE SET version = EXCLUDED.version, hint = EXCLUDED.hint,
            saved_at = EXCLUDED.saved_at, refused_at = EXCLUDED.refused_at, secret = EXCLUDED.secret`,
      );
    });
  }
  async refuse(context: AccessContext, savedAt: string, at: string) {
    await this.database.run(context, "accounts:write", async (tx) => {
      await tx.execute(
        sql`UPDATE vintilha.open_finance_keys SET refused_at = ${at}::timestamptz WHERE tenant_id = ${context.tenantId}::uuid AND saved_at = ${savedAt}::timestamptz AND refused_at IS NULL`,
      );
    });
  }
  async remove(context: AccessContext) {
    await this.database.run(context, "accounts:write", async (tx) => {
      await tx.execute(
        sql`DELETE FROM vintilha.open_finance_keys WHERE tenant_id = ${context.tenantId}::uuid`,
      );
    });
  }
}

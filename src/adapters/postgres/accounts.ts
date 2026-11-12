import { sql } from "drizzle-orm";
import { z } from "zod";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import { accountDetailsSchema } from "@/modules/accounts/application/validation";
import type {
  Account,
  AccountDetails,
} from "@/modules/accounts/domain/account";
import {
  ApplicationFailure,
  type AccessContext,
} from "@/modules/access/application/access";
import { ProtectionFailure } from "@/modules/protection/application/encryption";
import { recordSyncChange, TenantDatabase } from "./tenant-database";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { privateRuntimeAllowed } from "@/bootstrap/private-runtime";

const storedAccount = accountDetailsSchema.extend({
  archived: z.boolean(),
  sortOrder: z.number().int().optional(),
});
type Stored = z.infer<typeof storedAccount>;

/** Account identification is not financial data: it is stored readable, with RLS and versioning. */
export class PostgresAccounts implements AccountRepository {
  constructor(private readonly database: TenantDatabase) {
    if (!privateRuntimeAllowed(process.env))
      throw new Error("Synthetic persistence disabled in production");
  }
  private unpack(
    context: AccessContext,
    row: Record<string, unknown>,
  ): Account {
    const parsed = storedAccount.safeParse(row.data);
    if (!parsed.success) throw new ProtectionFailure("integrity");
    return {
      ...parsed.data,
      id: String(row.id),
      tenantId: context.tenantId,
      version: Number(row.version),
    };
  }
  async list(context: AccessContext) {
    return this.database.run(context, "accounts:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT id::text AS id, version, data FROM vintilha.accounts WHERE tenant_id = ${context.tenantId}::uuid ORDER BY id`,
      );
      return rows.map((row) => this.unpack(context, row));
    });
  }
  async find(context: AccessContext, id: string) {
    return this.database.run(context, "accounts:read", async (tx) => {
      if (!z.string().uuid().safeParse(id).success) return undefined;
      const { rows } = await tx.execute(
        sql`SELECT id::text AS id, version, data FROM vintilha.accounts WHERE tenant_id = ${context.tenantId}::uuid AND id = ${id}::uuid`,
      );
      return rows[0] ? this.unpack(context, rows[0]) : undefined;
    });
  }
  async create(
    context: AccessContext,
    details: AccountDetails,
    requestId?: string,
  ) {
    return this.database.run(context, "accounts:write", async (tx) => {
      // Serialize creation/retries for this tenant only, including concurrent requests.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${context.tenantId}, 0))`,
      );
      if (requestId) {
        const { rows } = await tx.execute(
          sql`SELECT account_id::text AS account_id, data FROM vintilha.account_requests WHERE tenant_id = ${context.tenantId}::uuid AND id = ${requestId}::uuid`,
        );
        const request = rows[0];
        if (request) {
          // jsonb does not keep key order: compare structurally.
          if (!isDeepStrictEqual(request.data, details))
            throw new ApplicationFailure("conflict");
          const found = await tx.execute(
            sql`SELECT id::text AS id, version, data FROM vintilha.accounts WHERE tenant_id = ${context.tenantId}::uuid AND id = ${String(request.account_id)}::uuid`,
          );
          if (!found.rows[0]) throw new ProtectionFailure("integrity");
          return this.unpack(context, found.rows[0]);
        }
      }
      const id = randomUUID();
      const payload: Stored = { ...details, archived: false };
      await tx.execute(
        sql`INSERT INTO vintilha.accounts (tenant_id, id, version, data) VALUES (${context.tenantId}::uuid, ${id}::uuid, 1, ${JSON.stringify(payload)}::jsonb)`,
      );
      if (requestId)
        await tx.execute(
          sql`INSERT INTO vintilha.account_requests (tenant_id, id, account_id, data) VALUES (${context.tenantId}::uuid, ${requestId}::uuid, ${id}::uuid, ${JSON.stringify(details)}::jsonb)`,
        );
      recordSyncChange(tx, {
        collection: "accounts.accounts",
        id,
        version: 1,
        op: "upsert",
      });
      return { ...payload, id, tenantId: context.tenantId, version: 1 };
    });
  }
  async update(
    context: AccessContext,
    id: string,
    version: number,
    change: Partial<AccountDetails> & {
      archived?: boolean;
      sortOrder?: number;
    },
  ) {
    return this.database.run(context, "accounts:write", async (tx) => {
      if (!z.string().uuid().safeParse(id).success)
        throw new ApplicationFailure("notFound");
      const { rows } = await tx.execute(
        sql`SELECT id::text AS id, version, data FROM vintilha.accounts WHERE tenant_id = ${context.tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`,
      );
      if (!rows[0]) throw new ApplicationFailure("notFound");
      if (Number(rows[0].version) !== version)
        throw new ApplicationFailure("conflict");
      const previous = this.unpack(context, rows[0]);
      const payload = storedAccount.parse({
        nickname: previous.nickname,
        institutionId: previous.institutionId,
        type: previous.type,
        currency: previous.currency,
        favorite: previous.favorite,
        maskedIdentifier: previous.maskedIdentifier ?? null,
        sortOrder: previous.sortOrder ?? 0,
        archived: previous.archived,
        ...change,
      });
      await tx.execute(
        sql`UPDATE vintilha.accounts SET version = ${version + 1}, data = ${JSON.stringify(payload)}::jsonb WHERE tenant_id = ${context.tenantId}::uuid AND id = ${id}::uuid AND version = ${version}`,
      );
      recordSyncChange(tx, {
        collection: "accounts.accounts",
        id,
        version: version + 1,
        op: "upsert",
      });
      return {
        ...payload,
        id,
        tenantId: context.tenantId,
        version: version + 1,
      };
    });
  }
}

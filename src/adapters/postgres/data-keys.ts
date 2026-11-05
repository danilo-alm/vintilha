import { sql } from "drizzle-orm";
import {
  ProtectionFailure,
  type DataKeyRegistry,
  type StoredDataKey,
} from "@/modules/protection/application/encryption";
import type { TenantTransaction } from "./tenant-database";

/**
 * `vintilha.data_keys` read through a transaction opened by `TenantDatabase.run`: RLS limits it to
 * the authorized tenant and the explicit filter repeats that scope. Runtime roles may only SELECT
 * and INSERT; rows are never updated or deleted, so older versions stay readable.
 */
export class PostgresDataKeys implements DataKeyRegistry {
  constructor(
    private readonly tx: TenantTransaction,
    private readonly tenantId: string,
  ) {}
  private static key(row: Record<string, unknown> | undefined) {
    if (!row) return null;
    const key: StoredDataKey = {
      id: String(row.id),
      purpose: String(row.purpose),
      version: Number(row.version),
      wrappedKey: {
        reference: String(row.kek_reference),
        ciphertext: String(row.wrapped_key),
      },
    };
    if (!Number.isInteger(key.version) || key.version < 1)
      throw new ProtectionFailure("integrity");
    return key;
  }
  async current(purpose: string) {
    const { rows } = await this.tx.execute(
      sql`SELECT id::text AS id, purpose, version, kek_reference, wrapped_key FROM vintilha.data_keys WHERE tenant_id = ${this.tenantId}::uuid AND purpose = ${purpose} ORDER BY version DESC LIMIT 1`,
    );
    return PostgresDataKeys.key(rows[0]);
  }
  async find(purpose: string, id: string) {
    const { rows } = await this.tx.execute(
      sql`SELECT id::text AS id, purpose, version, kek_reference, wrapped_key FROM vintilha.data_keys WHERE tenant_id = ${this.tenantId}::uuid AND purpose = ${purpose} AND id = ${id}::uuid`,
    );
    return PostgresDataKeys.key(rows[0]);
  }
  async add(key: StoredDataKey) {
    const { rows } = await this.tx.execute(
      sql`INSERT INTO vintilha.data_keys (tenant_id, id, purpose, version, kek_reference, wrapped_key) VALUES (${this.tenantId}::uuid, ${key.id}::uuid, ${key.purpose}, ${key.version}, ${key.wrappedKey.reference}, ${key.wrappedKey.ciphertext}) ON CONFLICT (tenant_id, purpose, version) DO NOTHING RETURNING id`,
    );
    return rows.length === 1;
  }
}

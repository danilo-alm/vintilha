import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import type { TenantDatabase } from "@/adapters/postgres/tenant-database";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type {
  ApiToken,
  TokenScope,
  TokenSecrets,
  TokensRepository,
} from "@/modules/api-tokens/application/tokens";
import type { AccessContext } from "@/modules/access/application/access";
import { PostgresStateStore } from "@/adapters/postgres/state-store";
import { internalSpecs } from "@/adapters/postgres/collection-specs";

const compact = (uuid: string) => uuid.replaceAll("-", "");
const expand = (hex: string) =>
  `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");
/** `vtl_<tenant>_<token id>_<secret>`. The secret has 256 random bits, so a plain hash is enough. */
export const opaqueTokens: TokenSecrets = {
  issue(tenantId, tokenId) {
    const token = `vtl_${compact(tenantId)}_${compact(tokenId)}_${randomBytes(32).toString("base64url")}`;
    return { token, hash: hashOf(token) };
  },
};
const pattern = /^vtl_([0-9a-f]{32})_([0-9a-f]{32})_[\w-]{43}$/u;
/** A session string a Cookie header cannot produce: HTTP header values never contain NUL. */
const marker = "\u0000token:";
export const tokenSession = (token: string) => `${marker}${token}`;
export const isTokenSession = (value: string | undefined): value is string =>
  !!value && value.startsWith(marker);
export const tokenFrom = (session: string) => session.slice(marker.length);

export class PostgresTokens implements TokensRepository {
  private readonly store: PostgresStateStore<{ tokens: ApiToken[] }>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<{ tokens: ApiToken[] }>(
      database,
      keys,
      { tokens: internalSpecs.apiTokens },
      { read: "tokens:read", write: "tokens:write" },
      "tokens",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(
    context: AccessContext,
    change: (state: { tokens: ApiToken[] }) => T,
  ) {
    return this.store.change(context, change);
  }
}
export interface VerifiedToken {
  userId: string;
  tenantId: string;
  scopes: TokenScope[];
}
/** Runs before any session exists, scoped by the tenant the token names, under the same RLS. */
export class TokenVerifier {
  constructor(private readonly pool: Pool) {}
  async verify(token: string): Promise<VerifiedToken | null> {
    const match = pattern.exec(token);
    if (!match) return null;
    const tenantId = expand(match[1]!),
      tokenId = expand(match[2]!);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('vintilha.tenant_id', $1, true)", [
        tenantId,
      ]);
      const { rows } = await client.query(
        "SELECT t.data, o.owner_user_id::text AS owner FROM vintilha.api_tokens t JOIN vintilha.tenants o ON o.id = t.tenant_id WHERE t.tenant_id = $1::uuid AND t.id = $2::uuid",
        [tenantId, tokenId],
      );
      const row = rows[0];
      const data = row?.data as ApiToken | undefined;
      const expected = Buffer.from(data?.hash ?? "".padEnd(64, "0"), "hex");
      const actual = Buffer.from(hashOf(token), "hex");
      const matches =
        expected.length === actual.length && timingSafeEqual(expected, actual);
      const now = new Date().toISOString();
      if (
        !data ||
        !matches ||
        data.revokedAt ||
        (data.expiresAt && data.expiresAt <= now)
      ) {
        await client.query("COMMIT");
        return null;
      }
      // Updated at most once a minute: reads must not turn into a write per request.
      if (!data.lastUsedAt || now.slice(0, 16) !== data.lastUsedAt.slice(0, 16))
        await client.query(
          "UPDATE vintilha.api_tokens SET data = data || jsonb_build_object('lastUsedAt', $1::text) WHERE tenant_id = $2::uuid AND id = $3::uuid",
          [now, tenantId, tokenId],
        );
      await client.query("COMMIT");
      return { userId: String(row.owner), tenantId, scopes: data.scopes };
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      return null;
    } finally {
      client.release();
    }
  }
}

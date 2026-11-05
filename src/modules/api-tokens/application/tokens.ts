import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";

export const tokenScopes = [
  "accounts",
  "ledger",
  "cards",
  "planning",
  "investments",
  "reports",
] as const;
export type TokenScope = (typeof tokenScopes)[number];
export interface ApiToken {
  id: string;
  version: number;
  name: string;
  /** Read only by design (RF-30): a token never holds a write capability. */
  scopes: TokenScope[];
  /** Short label from the token id, to recognize it in the list. The secret is never stored or shown again. */
  prefix: string;
  hash: string;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}
export interface TokensRepository {
  read(context: AccessContext): Promise<{ tokens: ApiToken[] }>;
  change<T>(
    context: AccessContext,
    change: (state: { tokens: ApiToken[] }) => T,
  ): Promise<T>;
}
export interface TokenSecrets {
  /** Random token bound to the tenant, and the hash kept for verification. */
  issue(tenantId: string, tokenId: string): { token: string; hash: string };
}
const createSchema = z
  .object({
    name: z.string().max(80).trim().min(1),
    scopes: z.array(z.enum(tokenScopes)).min(1),
    expiresAt: z.string().datetime().nullable(),
  })
  .strict();
const present = ({ hash, ...token }: ApiToken) => {
  void hash;
  return token;
};
export class ApiTokens {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: TokensRepository,
    private readonly secrets: TokenSecrets,
    private readonly runtime: { id(): string; now(): string },
  ) {}
  async list(session: string | undefined) {
    const context = await this.access.authorize(session, "tokens:read");
    const { tokens } = await this.repository.read(context);
    return tokens
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(present);
  }
  /** The token is returned once; only its hash remains. */
  async create(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "tokens:write");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const id = this.runtime.id();
    const { token, hash } = this.secrets.issue(context.tenantId, id);
    const created = await this.repository.change(context, (state) => {
      if (state.tokens.filter((item) => !item.revokedAt).length >= 20)
        throw new ApplicationFailure("capacity");
      const item: ApiToken = {
        ...parsed.data,
        scopes: [...new Set(parsed.data.scopes)],
        id,
        version: 0,
        prefix: `vtl_${id.slice(0, 8)}`,
        hash,
        createdAt: this.runtime.now(),
        lastUsedAt: null,
        revokedAt: null,
      };
      state.tokens.push(item);
      return item;
    });
    return { token, record: present(created) };
  }
  async revoke(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "tokens:write");
    return this.repository.change(context, (state) => {
      const item = state.tokens.find((token) => token.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      item.revokedAt ??= this.runtime.now();
      return present(item);
    });
  }
}

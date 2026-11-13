import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";

import { type ApiToken } from "../domain/token";
export { tokenScopes, type ApiToken, type TokenScope } from "../domain/token";
import { tokenScopes } from "../domain/token";
import { createToken, revokeToken } from "../commands/tokens";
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
    const created = await this.repository.change(context, (state) =>
      createToken(
        state,
        { ...parsed.data, id, hash },
        { now: this.runtime.now() },
      ),
    );
    return { token, record: present(created) };
  }
  async revoke(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "tokens:write");
    return this.repository.change(context, (state) =>
      present(revokeToken(state, { id }, { now: this.runtime.now() })),
    );
  }
}

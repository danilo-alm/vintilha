import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type { ApiToken, TokenScope } from "../domain/token";

/** At most 20 active tokens; only the hash of the secret is kept. */
export function createToken(
  state: { tokens: ApiToken[] },
  input: {
    id: string;
    hash: string;
    name: string;
    scopes: TokenScope[];
    expiresAt: string | null;
  },
  context: Pick<CommandContext, "now">,
): ApiToken {
  if (state.tokens.filter((item) => !item.revokedAt).length >= 20)
    throw new ApplicationFailure("capacity");
  const { id, hash, ...details } = input;
  const item: ApiToken = {
    ...details,
    scopes: [...new Set(details.scopes)],
    id,
    version: 0,
    prefix: `vtl_${id.slice(0, 8)}`,
    hash,
    createdAt: context.now,
    lastUsedAt: null,
    revokedAt: null,
  };
  state.tokens.push(item);
  return item;
}

/** Revocation keeps the first instant it happened. */
export function revokeToken(
  state: { tokens: ApiToken[] },
  input: { id: string },
  context: Pick<CommandContext, "now">,
) {
  const item = state.tokens.find((token) => token.id === input.id);
  if (!item) throw new ApplicationFailure("notFound");
  item.revokedAt ??= context.now;
  return item;
}

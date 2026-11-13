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

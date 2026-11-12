/** Synthetic workspace capabilities only; not the final role model. */
export type AccountCapability =
  | "accounts:read"
  | "accounts:write"
  | "ledger:read"
  | "ledger:write"
  | "balances:read"
  | "balances:write"
  | "cards:read"
  | "cards:write"
  | "planning:read"
  | "planning:write"
  | "investments:read"
  | "investments:write"
  | "sharing:read"
  | "sharing:write"
  | "notifications:read"
  | "notifications:write"
  | "reports:read"
  | "reports:write"
  | "tokens:read"
  | "tokens:write"
  /** Request or deliver a transactional e-mail in the space's own scope. */
  | "email:write";

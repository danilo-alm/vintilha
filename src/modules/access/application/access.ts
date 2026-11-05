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
export interface AccessContext {
  readonly actorId: string;
  readonly tenantId: string;
}
export interface IdentityAccess {
  authorize(
    session: string | undefined,
    capability: AccountCapability,
  ): Promise<AccessContext>;
}
/** Server-issued contexts must be revalidated at infrastructure boundaries. */
export interface ContextAuthorization {
  verify(context: AccessContext, capability: AccountCapability): Promise<void>;
}

export type FailureCode =
  | "unauthenticated"
  | "forbidden"
  | "notFound"
  | "invalid"
  | "conflict"
  | "capacity"
  | "passwordChangeRequired"
  /** A feature that depends on an external provider with no active adapter. */
  | "serviceUnavailable";
const failureBrand = Symbol.for("vintilha.application.failure");
export class ApplicationFailure extends Error {
  readonly [failureBrand] = true;
  constructor(readonly code: FailureCode) {
    super(code);
    this.name = "ApplicationFailure";
  }
}

/** Next dev/HMR can load distinct class copies across route bundles. */
export function isApplicationFailure(
  error: unknown,
): error is ApplicationFailure {
  return (
    typeof error === "object" &&
    error !== null &&
    failureBrand in error &&
    error[failureBrand] === true
  );
}

import type { AccountCapability } from "../contracts/capabilities";
export type { AccountCapability } from "../contracts/capabilities";
export {
  ApplicationFailure,
  isApplicationFailure,
  type FailureCode,
  type FailureSubject,
} from "../contracts/failures";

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
  /** `fresh: false` accepts what this same request confirmed moments ago; never before a commit. */
  verify(
    context: AccessContext,
    capability: AccountCapability,
    options?: { fresh?: boolean },
  ): Promise<void>;
}

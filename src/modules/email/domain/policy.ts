import type { EmailFailureCode } from "@/modules/connectors/ports";

/** Limits of this increment. Operational parameters, not a delivery promise. */
export const emailMaxAttempts = 5;
export const emailLeaseSeconds = 120;
export const emailMaxPendingHours = 72;
export const emailContentRetentionDays = 7;
export const emailHistoryRetentionDays = 30;

/** Every value that may reach the history. The closed list is what makes an error safe to show. */
export type EmailErrorCode =
  EmailFailureCode | "content-unreadable" | "expired" | "interrupted";

const profile: Record<
  EmailFailureCode,
  {
    /** Worth trying again by itself. */
    transient: boolean;
    /** The provider may have taken the message despite the failure. */
    ambiguous: boolean;
    /** The provider certainly refused it and the cause can be fixed outside the message. */
    repeatable: boolean;
  }
> = {
  "rate-limited": { transient: true, ambiguous: false, repeatable: true },
  "provider-unavailable": {
    transient: true,
    ambiguous: true,
    repeatable: false,
  },
  timeout: { transient: true, ambiguous: true, repeatable: false },
  network: { transient: true, ambiguous: true, repeatable: false },
  "invalid-request": { transient: false, ambiguous: false, repeatable: false },
  "duplicate-request": {
    transient: false,
    ambiguous: false,
    repeatable: false,
  },
  authentication: { transient: false, ambiguous: false, repeatable: true },
  "account-blocked": { transient: false, ambiguous: false, repeatable: true },
};

export function retryDelaySeconds(attempts: number, requested: number | null) {
  const backoff = Math.min(3600, 30 * 4 ** Math.max(0, attempts - 1));
  return Math.max(backoff, Math.min(requested ?? 0, 3600));
}

export type EmailDecision =
  | { action: "retry"; delaySeconds: number; ambiguous: boolean }
  | { action: "fail"; retryable: boolean };

/**
 * `retryable` allows the operator to repeat by hand, which is only safe if no attempt could have
 * been accepted: the provider documents no idempotency guarantee to fall back on.
 */
export function decideAfterFailure(
  code: EmailFailureCode,
  claim: { attempts: number; ambiguous: boolean },
  retryAfterSeconds: number | null,
): EmailDecision {
  const { transient, ambiguous, repeatable } = profile[code];
  const uncertain = claim.ambiguous || ambiguous;
  if (transient && claim.attempts < emailMaxAttempts)
    return {
      action: "retry",
      delaySeconds: retryDelaySeconds(claim.attempts, retryAfterSeconds),
      ambiguous: uncertain,
    };
  return { action: "fail", retryable: repeatable && !uncertain };
}

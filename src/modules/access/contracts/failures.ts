import type { SyncCollection } from "@/modules/sync/contracts/collections";

/**
 * Failure codes shared by server, commands and clients. A command throws `ApplicationFailure` and
 * writes nothing; the server maps the code to HTTP, the app shows it on screen.
 */
export type FailureCode =
  | "unauthenticated"
  | "forbidden"
  | "notFound"
  | "invalid"
  | "conflict"
  | "capacity"
  /** Too many requests in a short time; the same request works after a wait. */
  | "rateLimited"
  | "passwordChangeRequired"
  /** A feature that depends on an external provider with no active adapter. */
  | "serviceUnavailable";
const failureBrand = Symbol.for("vintilha.application.failure");
/** The entity a failure is about; a conflict answers with its current version. */
export interface FailureSubject {
  collection: SyncCollection;
  id: string;
}
export class ApplicationFailure extends Error {
  readonly [failureBrand] = true;
  constructor(
    readonly code: FailureCode,
    readonly subject?: FailureSubject,
  ) {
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

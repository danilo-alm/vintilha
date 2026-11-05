/**
 * What the operator can see about the installation. Every state here comes from a check made in the
 * request or from the running configuration: nothing is simulated, and a service without a working
 * adapter says so instead of reporting a guess. Values of configuration never leave the server.
 */
export type ServiceState =
  "operational" | "unavailable" | "notConfigured" | "notImplemented";
export type ServiceGroup = "infrastructure" | "external";
export type ServiceId =
  | "database"
  | "object-storage"
  | "key-provider"
  | "job-queue"
  | "open-finance"
  | "market-data"
  | "ai"
  | "email";
export type ServiceFailure = "timeout" | "unreachable" | "denied" | "failed";
export interface ServiceCheck {
  id: ServiceId;
  group: ServiceGroup;
  state: ServiceState;
  /** Product or technology, never an address. */
  provider: string;
  latencyMs: number | null;
  failure: ServiceFailure | null;
  /** Names of the variables this service reads and whether each is set, never their values. */
  configuration: { name: string; present: boolean }[];
}
export interface ServiceProbe {
  check(): Promise<ServiceCheck>;
}
export interface PlatformStatus {
  checkedAt: string;
  services: ServiceCheck[];
}

export type ReadinessId =
  | "runtime-isolation"
  | "public-signup"
  | "audit-write-only"
  | "key-management"
  | "job-worker"
  | "backup-restore"
  | "audit-copy"
  | "audit-retention"
  | "administrator-recovery"
  | "operational-acceptance";
export interface ReadinessItem {
  id: ReadinessId;
  /** `done` is only for what the code enforces or this process verified. */
  state: "done" | "pending";
}
export interface SystemFacts {
  version: string;
  environment: string;
  runtime: string;
  startedAt: string;
  keyProvider: "local" | "gcp-kms";
}
export interface PlatformOperations extends SystemFacts {
  readiness: ReadinessItem[];
}
export function readinessOf(facts: SystemFacts): ReadinessItem[] {
  return [
    // Web cannot start with an administrative URL: assertRuntimeIsolation runs at composition.
    { id: "runtime-isolation", state: "done" },
    { id: "public-signup", state: "done" },
    { id: "audit-write-only", state: "done" },
    {
      id: "key-management",
      state: facts.keyProvider === "gcp-kms" ? "done" : "pending",
    },
    { id: "job-worker", state: "pending" },
    { id: "backup-restore", state: "pending" },
    { id: "audit-copy", state: "pending" },
    { id: "audit-retention", state: "pending" },
    { id: "administrator-recovery", state: "pending" },
    { id: "operational-acceptance", state: "pending" },
  ];
}

/** Removes a deleted tenant's private objects. Without its data keys they can no longer be opened. */
export interface TenantObjectEraser {
  erase(tenantId: string): Promise<void>;
}

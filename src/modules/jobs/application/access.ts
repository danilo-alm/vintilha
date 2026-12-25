import {
  ApplicationFailure,
  type AccessContext,
  type AccountCapability,
  type ContextAuthorization,
  type IdentityAccess,
} from "@/modules/access/application/access";

export const taskTypes = [
  "finance.sync",
  "reports.refresh",
  "notifications.refresh",
  "reports.pdf",
  "email.send",
] as const;
export type TaskType = (typeof taskTypes)[number];
const reads: readonly AccountCapability[] = [
  "accounts:read",
  "ledger:read",
  "balances:read",
  "cards:read",
  "planning:read",
  "investments:read",
];
const capabilities: Record<TaskType, readonly AccountCapability[]> = {
  "finance.sync": [
    ...reads,
    "accounts:write",
    "ledger:write",
    "balances:write",
    "cards:write",
    "investments:write",
  ],
  "reports.refresh": [...reads, "reports:read", "reports:write"],
  "notifications.refresh": [
    ...reads,
    "notifications:read",
    "notifications:write",
  ],
  "reports.pdf": ["reports:read", "reports:write"],
  // No financial capability: this task can read its own message and nothing else in the space.
  "email.send": ["email:write"],
};
export interface WorkerEligibility {
  verify(context: AccessContext): Promise<void>;
}
/** An instance belongs to one task, owner and purpose. It never accepts a browser credential. */
export class WorkerAccess implements IdentityAccess, ContextAuthorization {
  private readonly grants = new WeakMap<AccessContext, AccountCapability>();
  constructor(
    private readonly owner: AccessContext,
    readonly task: TaskType,
    private readonly eligibility: WorkerEligibility,
  ) {}
  async authorize(session: string | undefined, capability: AccountCapability) {
    if (session !== undefined || !capabilities[this.task].includes(capability))
      throw new ApplicationFailure("forbidden");
    await this.eligibility.verify(this.owner);
    const context = Object.freeze({ ...this.owner });
    this.grants.set(context, capability);
    return context;
  }
  async verify(context: AccessContext, capability: AccountCapability) {
    if (
      this.grants.get(context) !== capability ||
      context.tenantId !== this.owner.tenantId ||
      context.actorId !== this.owner.actorId
    )
      throw new ApplicationFailure("forbidden");
    await this.eligibility.verify(context);
  }
}

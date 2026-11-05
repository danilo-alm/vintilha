import type {
  PlanningRepository,
  PlanningState,
} from "@/modules/planning/application/planning";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

export class PostgresPlanning implements PlanningRepository {
  private readonly store: PostgresStateStore<PlanningState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<PlanningState>(
      database,
      keys,
      {
        budgets: {
          table: "planning_budgets",
          purpose: "planning-budget",
          secret: ["limit"],
        },
        goals: {
          table: "planning_goals",
          purpose: "planning-goal",
          secret: ["target", "essentialMonthly", "contributions"],
        },
        recurrences: {
          table: "planning_recurrences",
          purpose: "planning-recurrence",
          secret: ["amount", "exceptions"],
        },
        scenarios: {
          table: "planning_scenarios",
          purpose: "planning-scenario",
          secret: ["adjustments"],
        },
        dismissals: {
          table: "planning_dismissals",
          purpose: "planning-dismissal",
          secret: ["signature"],
        },
        envelopes: {
          table: "planning_envelopes",
          purpose: "planning-envelope",
          secret: ["allocations"],
        },
      },
      { read: "planning:read", write: "planning:write" },
      "planning",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(context: AccessContext, change: (state: PlanningState) => T) {
    return this.store.change(context, change);
  }
}

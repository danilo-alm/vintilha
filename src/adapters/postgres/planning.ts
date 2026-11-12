import type {
  PlanningRepository,
  PlanningState,
} from "@/modules/planning/application/planning";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";

export class PostgresPlanning implements PlanningRepository {
  private readonly store: PostgresStateStore<PlanningState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<PlanningState>(
      database,
      keys,
      {
        budgets: specs["planning.budgets"],
        goals: specs["planning.goals"],
        recurrences: specs["planning.recurrences"],
        scenarios: specs["planning.scenarios"],
        dismissals: specs["planning.dismissals"],
        envelopes: specs["planning.envelopes"],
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

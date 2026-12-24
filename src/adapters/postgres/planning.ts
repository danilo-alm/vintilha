import type {
  PlanningRepository,
  PlanningState,
} from "@/modules/planning/application/planning";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { PostgresLedger } from "./ledger";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";
import { changeWithLedger } from "./with-ledger";

export class PostgresPlanning implements PlanningRepository {
  private readonly store: PostgresStateStore<PlanningState>;
  private readonly ledger: PostgresLedger;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
    this.ledger = new PostgresLedger(database, keys);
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
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: PlanningState, ledger: LedgerState) => T,
    needs?: LedgerNeeds | ((state: PlanningState) => LedgerNeeds),
  ) {
    return changeWithLedger(
      { database: this.database, store: this.store, ledger: this.ledger },
      "planning:write",
      context,
      ledgerContext,
      change,
      needs,
    );
  }
}

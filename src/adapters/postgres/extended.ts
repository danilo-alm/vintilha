import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type {
  NotificationsRepository,
  NotificationsState,
} from "@/modules/notifications/application/notifications";
import type {
  ReportsRepository,
  ReportsState,
} from "@/modules/reports/application/reports";
import type {
  SharingRepository,
  SharingState,
} from "@/modules/sharing/application/sharing";
import type {
  SharedExpense,
  PersonalObligation,
} from "@/modules/sharing/domain/sharing";
import {
  openSharing,
  storeSharing,
  type StoredSharing,
} from "@/modules/sharing/domain/sharing";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { PostgresLedger } from "./ledger";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";

interface SharingRows {
  expenses: StoredSharing<SharedExpense>[];
  obligations: StoredSharing<PersonalObligation>[];
}
export class PostgresSharing implements SharingRepository {
  private readonly store: PostgresStateStore<SharingRows>;
  private readonly ledger: PostgresLedger;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
    this.ledger = new PostgresLedger(database, keys);
    this.store = new PostgresStateStore<SharingRows>(
      database,
      keys,
      {
        expenses: specs["sharing.expenses"],
        obligations: specs["sharing.obligations"],
      },
      { read: "sharing:read", write: "sharing:write" },
      "sharing",
    );
  }
  private state(rows: SharingRows): SharingState {
    return {
      expenses: rows.expenses.map((item) => openSharing<SharedExpense>(item)),
      obligations: rows.obligations.map((item) =>
        openSharing<PersonalObligation>(item),
      ),
    };
  }
  private publish(rows: SharingRows, state: SharingState) {
    rows.expenses = state.expenses.map(storeSharing);
    rows.obligations = state.obligations.map(storeSharing);
  }
  async read(context: AccessContext) {
    return this.state(await this.store.read(context));
  }
  change<T>(context: AccessContext, change: (state: SharingState) => T) {
    return this.store.change(context, (rows) => {
      const state = this.state(rows);
      const result = change(state);
      this.publish(rows, state);
      return result;
    });
  }
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: SharingState, ledger: LedgerState) => T,
    needs?: LedgerNeeds,
  ) {
    return this.database.run(
      context,
      "sharing:write",
      (tx) =>
        this.store.changeIn(tx, context, (rows) =>
          this.ledger.changeLedgerIn(
            tx,
            ledgerContext,
            (ledger) => {
              const state = this.state(rows);
              const result = change(state, ledger);
              this.publish(rows, state);
              return result;
            },
            needs,
          ),
        ),
      [{ context: ledgerContext, capability: "ledger:write" }],
    );
  }
}
export class PostgresNotifications implements NotificationsRepository {
  private readonly store: PostgresStateStore<NotificationsState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<NotificationsState>(
      database,
      keys,
      {
        notifications: specs["notifications.notifications"],
        preferences: specs["notifications.preferences"],
      },
      { read: "notifications:read", write: "notifications:write" },
      "notifications",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(context: AccessContext, change: (state: NotificationsState) => T) {
    return this.store.change(context, change);
  }
}
export class PostgresReports implements ReportsRepository {
  private readonly store: PostgresStateStore<ReportsState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<ReportsState>(
      database,
      keys,
      {
        versions: specs["reports.versions"],
        schedules: specs["reports.schedules"],
        closings: specs["reports.closings"],
      },
      { read: "reports:read", write: "reports:write" },
      "reports",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(context: AccessContext, change: (state: ReportsState) => T) {
    return this.store.change(context, change);
  }
}

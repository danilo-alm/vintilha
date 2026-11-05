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
  Settlement,
} from "@/modules/sharing/domain/sharing";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { PostgresLedger } from "./ledger";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

type StoredSharing<T extends SharedExpense | PersonalObligation> = Omit<
  T,
  "settlements"
> & {
  settlements: Omit<Settlement, "amount">[];
  settlementAmounts: Record<string, string>;
};
interface SharingRows {
  expenses: StoredSharing<SharedExpense>[];
  obligations: StoredSharing<PersonalObligation>[];
}
function storeSharing<T extends SharedExpense | PersonalObligation>(
  item: T,
): StoredSharing<T> {
  return {
    ...item,
    settlements: item.settlements.map(({ amount, ...metadata }) => {
      void amount;
      return metadata;
    }),
    settlementAmounts: Object.fromEntries(
      item.settlements.map((payment) => [payment.id, payment.amount]),
    ),
  };
}
function openSharing<T extends SharedExpense | PersonalObligation>(
  item: StoredSharing<T>,
): T {
  const { settlementAmounts, ...rest } = item;
  return {
    ...rest,
    settlements: item.settlements.map((payment) => ({
      ...payment,
      // Existing splits stored the complete settlement in the envelope; continue to read them.
      amount: settlementAmounts?.[payment.id] ?? (payment as Settlement).amount,
    })),
  } as unknown as T;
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
        expenses: {
          table: "shared_expenses",
          purpose: "shared-expense",
          secret: ["total", "shares", "settlementAmounts"],
          softDelete: true,
        },
        obligations: {
          table: "personal_obligations",
          purpose: "personal-obligation",
          secret: ["amount", "settlementAmounts"],
          softDelete: true,
        },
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
  ) {
    return this.database.run(
      context,
      "sharing:write",
      (tx) =>
        this.store.changeIn(tx, context, (rows) =>
          this.ledger.changeLedgerIn(tx, ledgerContext, (ledger) => {
            const state = this.state(rows);
            const result = change(state, ledger);
            this.publish(rows, state);
            return result;
          }),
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
        notifications: { table: "notifications", purpose: "notification" },
        preferences: {
          table: "notification_preferences",
          purpose: "notification-preferences",
        },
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
        versions: {
          table: "report_versions",
          purpose: "report-version",
          secret: ["document"],
        },
        schedules: { table: "report_schedules", purpose: "report-schedule" },
        closings: {
          table: "period_closings",
          purpose: "period-closing",
          secret: ["totals"],
        },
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

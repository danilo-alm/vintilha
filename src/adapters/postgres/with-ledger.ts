import type {
  AccessContext,
  AccountCapability,
} from "@/modules/access/application/access";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import type { PostgresLedger } from "./ledger";
import type { PostgresStateStore, Versioned } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

/**
 * A module and the ledger change in one transaction, which commits or rolls back whole. The locks
 * are always taken in this order, the module and then the ledger, so two of these never deadlock.
 * `needs` may depend on the module's rows, which are already locked when it is asked.
 */
export function changeWithLedger<S extends { [K in keyof S]: Versioned[] }, T>(
  {
    database,
    store,
    ledger,
  }: {
    database: TenantDatabase;
    store: PostgresStateStore<S>;
    ledger: PostgresLedger;
  },
  capability: AccountCapability,
  context: AccessContext,
  ledgerContext: AccessContext,
  change: (rows: S, ledger: LedgerState) => T,
  needs?: LedgerNeeds | ((rows: S) => LedgerNeeds),
): Promise<T> {
  return database.run(
    context,
    capability,
    (tx) =>
      store.changeIn(tx, context, (rows) =>
        ledger.changeLedgerIn(
          tx,
          ledgerContext,
          (state) => change(rows, state),
          typeof needs === "function" ? needs(rows) : needs,
        ),
      ),
    [{ context: ledgerContext, capability: "ledger:write" }],
  );
}

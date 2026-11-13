"use client";

import { useMemo } from "react";
import { accountList } from "@/modules/accounts/read-models/accounts-page";
import type { AccountRecord } from "@/modules/accounts/domain/account";
import {
  toBalanceReference,
  type StoredBalanceReference,
} from "@/modules/balances/domain/balance";
import { balanceSummaries } from "@/modules/balances/read-models/balances";
import { latestStatements } from "@/modules/reconciliation/read-models/reconciliations";
import type { SyncCollection } from "@/modules/sync/contracts/collections";
import {
  entitiesOf,
  type EntityState,
} from "@/modules/sync/read-models/entity-state";
import {
  emptyLedgerState,
  entryFromRecord,
  type EntryRecord,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import { todayInBrazil } from "./brazil-date";
import { useSyncedState } from "./synced-state";

type Stored<T> = T & { id: string; version: number };

/** Re-runs a selector only when one of the collections it reads changed. */
function useSelected<T>(
  collections: readonly SyncCollection[],
  select: (state: EntityState) => T,
) {
  const { state, error, retry } = useSyncedState(collections);
  const key = state
    ? collections.map((name) => state.revisions[name] ?? 0).join(",")
    : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => (state ? select(state) : null), [key]);
  return { data, error, retry };
}

const list = <T>(state: EntityState, collection: SyncCollection) =>
  entitiesOf<T>(state, collection) ?? [];

/** Ledger collections as the domain reads them; movements go through their record codec. */
export const ledgerCollections = [
  "ledger.entries",
  "ledger.labels",
  "ledger.rules",
  "ledger.views",
  "ledger.batches",
  "ledger.rates",
  "ledger.reviewDismissals",
  "ledger.attachments",
  "ledger.reconciliations",
] as const satisfies readonly SyncCollection[];

export function ledgerStateOf(state: EntityState): LedgerState {
  return {
    ...emptyLedgerState(),
    entries: list<EntryRecord>(state, "ledger.entries").map((record) =>
      entryFromRecord(record, ""),
    ),
    labels: list(state, "ledger.labels"),
    rules: list(state, "ledger.rules"),
    views: list(state, "ledger.views"),
    batches: list(state, "ledger.batches"),
    rates: list(state, "ledger.rates"),
    dismissals: list(state, "ledger.reviewDismissals"),
    attachments: list(state, "ledger.attachments"),
    reconciliations: list(state, "ledger.reconciliations"),
    imports: list(state, "ledger.imports"),
  } as LedgerState;
}

export function accountsOf(state: EntityState) {
  return accountList(list<Stored<AccountRecord>>(state, "accounts.accounts"));
}

const balanceCollections = [
  "accounts.accounts",
  "balances.references",
  "ledger.entries",
  "ledger.rates",
  "ledger.reconciliations",
] as const satisfies readonly SyncCollection[];

/** Balance of every account, as `/api/accounts/balances` answers it. */
export function balancesOf(state: EntityState, today = todayInBrazil()) {
  const ledger = ledgerStateOf(state);
  return balanceSummaries(
    {
      accounts: list<Stored<AccountRecord>>(state, "accounts.accounts"),
      references: list<StoredBalanceReference>(state, "balances.references").map(
        toBalanceReference,
      ),
      entries: ledger.entries,
      rates: ledger.rates,
    },
    latestStatements(ledger.reconciliations),
    today,
  );
}

export function useAccounts() {
  return useSelected(["accounts.accounts"], accountsOf);
}

export function useBalances() {
  return useSelected(balanceCollections, (state) => balancesOf(state));
}

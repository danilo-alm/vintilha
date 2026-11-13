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
import { isApplicationFailure } from "@/modules/access/contracts/failures";
import { filtersSchema } from "@/modules/transactions/contracts/validation";
import type { Label, SavedView } from "@/modules/transactions/domain/ledger";
import { filtersFromQuery } from "@/modules/transactions/presentation/filters-query";
import { ledgerQuery } from "@/modules/transactions/read-models/query";
import type { CardsState } from "@/modules/cards/domain/card";
import { viewQuerySchema } from "@/modules/cards/contracts/validation";
import {
  cardPayments,
  cardsCollection,
} from "@/modules/cards/read-models/cards";
import { todayInBrazil } from "./brazil-date";
import { useSyncedState } from "./synced-state";

type Stored<T> = T & { id: string; version: number };

/** Re-runs a selector only when one of the collections it reads changed. */
function useSelected<T>(
  collections: readonly SyncCollection[],
  select: (state: EntityState) => T,
  /** Parameters the selection also depends on (filters, month). */
  parameters = "",
) {
  const { state, error, retry } = useSyncedState(collections);
  const key = state
    ? `${collections.map((name) => state.revisions[name] ?? 0).join(",")}|${parameters}`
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
      references: list<StoredBalanceReference>(
        state,
        "balances.references",
      ).map(toBalanceReference),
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

/** Labels, saved views (by name) and accounts, as the movement forms and filters need them. */
export function useLedgerSupport() {
  return useSelected(
    ["accounts.accounts", "ledger.labels", "ledger.views"],
    (state) => ({
      accounts: accountsOf(state),
      labels: list<Label>(state, "ledger.labels"),
      views: [...list<SavedView>(state, "ledger.views")].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    }),
  );
}

/**
 * The movements screen for a query string, as `/api/ledger/entries` answers it. Filters that do
 * not parse, or name an unknown account or label, are `invalid` instead of a result.
 */
export function useLedgerResult(query: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections],
    (
      state,
    ): { invalid: true } | { invalid: false; result: LedgerQueryView } => {
      const parsed = filtersSchema.safeParse(
        filtersFromQuery(new URLSearchParams(query)),
      );
      if (!parsed.success) return { invalid: true };
      try {
        return {
          invalid: false,
          result: ledgerQuery(
            ledgerStateOf(state),
            accountsOf(state),
            parsed.data,
          ),
        };
      } catch (error) {
        if (isApplicationFailure(error)) return { invalid: true };
        throw error;
      }
    },
    query,
  );
}
type LedgerQueryView = ReturnType<typeof ledgerQuery>;

export function cardsStateOf(state: EntityState): CardsState {
  return {
    cards: list(state, "cards.cards"),
    charges: list(state, "cards.charges"),
    obligations: list(state, "cards.obligations"),
  } as CardsState;
}
const cardCollections = [
  "accounts.accounts",
  "cards.cards",
  "cards.charges",
  "cards.obligations",
  "ledger.entries",
] as const satisfies readonly SyncCollection[];

/** The Cards collection for a month, as `/api/cards/collection` answers it. */
export function useCardsCollection(month: string) {
  return useSelected(
    cardCollections,
    (state) => {
      const today = todayInBrazil();
      const valid = viewQuerySchema.safeParse({ month });
      return {
        ...cardsCollection(
          cardsStateOf(state),
          cardPayments(ledgerStateOf(state).entries),
          (valid.success ? valid.data.month : undefined) ?? today.slice(0, 7),
          today,
        ),
        accounts: accountsOf(state)
          .filter((account) => !account.archived)
          .map(({ id, nickname }) => ({ id, nickname })),
      };
    },
    month,
  );
}

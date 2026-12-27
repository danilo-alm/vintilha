"use client";

import { useMemo } from "react";
import type { SyncCollection } from "@/modules/sync/contracts/collections";
import type { EntityState } from "@/modules/sync/read-models/entity-state";
import {
  accountBalancesOf,
  accountCollections,
  accountDetailOf,
  accountsOf,
  assetDetailOf,
  cardCollections,
  cardDetailOf,
  cardsCollectionOf,
  cardsStateOf,
  entryDetailOf,
  importDetailOf,
  importsPageOf,
  investmentCollections,
  investmentsHomeOf,
  ledgerCollections,
  ledgerResultOf,
  ledgerSupportOf,
  movementSupportOf,
  netWorthCollections,
  netWorthOf,
  notificationCenterOf,
  goalAllocationsOf,
  openingDatesOf,
  organizationOf,
  overviewCollections,
  overviewPageOf,
  payeeCollections,
  payeeDetailOf,
  payeesPageOf,
  payeeSuggestionsOf,
  planningCollections,
  planningPageOf,
  planningSummaryOf,
  rateEffectOf,
  ratesOf,
  reconciliationDetailOf,
  reconciliationsOf,
  reviewPageOf,
  sharingDetailOf,
  sharingPageOf,
  nicknamesOf,
  spendingFactsOf,
  type PlanningPage,
} from "@/modules/sync/read-models/screens";
import {
  cardsWithCategory,
  purchasesBetween,
} from "@/modules/cards/read-models/cards";
import type { AccountView } from "@/modules/transactions/presentation/account-history";
import { todayInBrazil } from "./brazil-date";
import { useLoadedState, useSyncedState } from "./synced-state";

export type {
  PlanningPage,
  PlanningPageResult,
} from "@/modules/sync/read-models/screens";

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

/** The same over what this tab already holds; it asks for nothing that is missing. */
function useLoaded<T>(
  collections: readonly SyncCollection[],
  select: (state: EntityState) => T,
  parameters = "",
) {
  const state = useLoadedState();
  const key = `${collections.map((name) => state.revisions[name] ?? 0).join()}|${parameters}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => select(state), [key]);
}

export function useAccounts() {
  return useSelected(["accounts.accounts"], accountsOf);
}

export function useBalances() {
  return useSelected(accountCollections, (state) =>
    accountBalancesOf(state, todayInBrazil()),
  );
}

/** Day of each account's opening balance, for the accounts already in this tab; reads nothing. */
export function useOpeningDates() {
  return openingDatesOf(useLoadedState());
}

/** Names already in use, from what this tab holds; reads nothing. */
export function useNicknames(collection: "accounts.accounts" | "cards.cards") {
  return nicknamesOf(useLoadedState(), collection);
}

/** What goals keep in each account, from what this tab holds; reads nothing. */
export function useGoalAllocations() {
  return goalAllocationsOf(useLoadedState());
}

export function useLedgerSupport() {
  return useSelected(
    // Opening balances let the entry form say when a movement stays out of the balance.
    [
      "accounts.accounts",
      "balances.references",
      "ledger.labels",
      "ledger.views",
    ],
    ledgerSupportOf,
  );
}

export function useLedgerResult(query: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections],
    (state) => ledgerResultOf(state, query),
    query,
  );
}

/** Cards with purchases in the category being looked at, from what this tab holds; reads nothing. */
export function useCardPurchasesIn(categoryId: string | null) {
  return useLoaded(
    ["cards.cards", "cards.charges", "ledger.labels"],
    (state) =>
      categoryId
        ? cardsWithCategory(
            cardsStateOf(state),
            categoryId,
            ledgerSupportOf(state).labels,
          )
        : [],
    categoryId ?? "",
  );
}

/** What went on the cards in a month, beside what left the accounts; reads nothing. */
export function useCardPurchasesOf(month: string | null) {
  return useLoaded(
    ["cards.cards", "cards.charges"],
    (state) =>
      month
        ? purchasesBetween(
            cardsStateOf(state).charges,
            `${month}-01`,
            `${month}-31`,
          ).total
        : null,
    month ?? "",
  );
}

export function useCardsCollection(month: string) {
  return useSelected(
    cardCollections,
    (state) => cardsCollectionOf(state, month, todayInBrazil()),
    month,
  );
}

export function useReviewPage(type: string | null) {
  return useSelected(
    [...planningCollections, "ledger.imports"],
    (state) => reviewPageOf(state, type, todayInBrazil()),
    type ?? undefined,
  );
}

export function useOverviewPage(query: string) {
  return useSelected(
    overviewCollections,
    (state) => overviewPageOf(state, query, todayInBrazil()),
    query,
  );
}

export function usePlanningSummary() {
  return useSelected(planningCollections, (state) =>
    planningSummaryOf(state, todayInBrazil()),
  );
}

export function usePlanningPage<K extends PlanningPage>(
  page: K,
  query: string,
) {
  return useSelected(
    planningCollections,
    (state) => planningPageOf(state, page, query, todayInBrazil()),
    `${page}|${query}`,
  );
}

/**
 * What was already spent, from what this tab holds; reads nothing. The planning screens are open
 * by then, and they load every collection it comes from.
 */
export function useSpendingFacts() {
  const today = todayInBrazil();
  return useLoaded(
    ["ledger.entries", "ledger.labels", "ledger.rates", "cards.charges"],
    (state) => spendingFactsOf(state, today),
    today,
  );
}

export function useInvestmentsHome() {
  return useSelected(investmentCollections, (state) =>
    investmentsHomeOf(state, todayInBrazil()),
  );
}

export function useNetWorth() {
  return useSelected(netWorthCollections, (state) =>
    netWorthOf(state, todayInBrazil()),
  );
}

export function useImportsPage() {
  return useSelected(
    ["accounts.accounts", "cards.cards", "ledger.imports"],
    importsPageOf,
  );
}

/** `months` is how many months of its history are open. */
export function useAccountDetail(id: string, view: AccountView, months = 1) {
  return useSelected(
    [
      "accounts.accounts",
      "balances.references",
      ...ledgerCollections,
      ...investmentCollections,
    ],
    (state) => accountDetailOf(state, id, view, todayInBrazil(), months),
    `${id}|${view}|${months}`,
  );
}

export function useCardDetail(id: string) {
  return useSelected(
    [...cardCollections, "ledger.labels"],
    (state) => cardDetailOf(state, id, todayInBrazil()),
    id,
  );
}

/**
 * Payees already used, from what this tab holds; reads nothing. The forms work without them, and
 * the background load brings every collection shortly after the first screen.
 */
export function usePayeeSuggestions() {
  return useLoaded(["ledger.entries", "cards.charges"], payeeSuggestionsOf);
}

/** What the form of a movement already knows, from what the tab holds; it reads nothing. */
export function useMovementSupport() {
  return useLoaded(
    [
      "ledger.entries",
      "ledger.rates",
      "ledger.rules",
      "cards.cards",
      "cards.charges",
    ],
    movementSupportOf,
  );
}

export function usePayees() {
  return useSelected(payeeCollections, payeesPageOf);
}

export function usePayeeDetail(name: string) {
  return useSelected(
    payeeCollections,
    (state) => payeeDetailOf(state, name),
    name,
  );
}

export function useEntryDetail(id: string, back: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections],
    (state) => entryDetailOf(state, id, back),
    `${id}|${back}`,
  );
}

export function useImportDetail(id: string, status?: string, fixed?: string) {
  return useSelected(
    ["accounts.accounts", "cards.cards", "ledger.imports"],
    (state) => importDetailOf(state, id, { status, fixed }),
    `${id}|${status ?? ""}|${fixed ?? ""}`,
  );
}

export function useAssetDetail(id: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections, ...investmentCollections],
    (state) => assetDetailOf(state, id, todayInBrazil()),
    id,
  );
}

export function useReconciliationDetail(id: string) {
  return useSelected(
    ["accounts.accounts", "balances.references", ...ledgerCollections],
    (state) => reconciliationDetailOf(state, id, todayInBrazil()),
    id,
  );
}

export function useSharingPage(
  person: string | null,
  splitId: string | null = null,
) {
  return useSelected(
    [
      "accounts.accounts",
      "sharing.expenses",
      "sharing.obligations",
      "cards.charges",
      ...ledgerCollections,
    ],
    (state) => sharingPageOf(state, person, todayInBrazil(), splitId),
    `${person ?? ""}|${splitId ?? ""}`,
  );
}

export function useSharingDetail(id: string) {
  return useSelected(
    ["accounts.accounts", "sharing.expenses", "sharing.obligations"],
    (state) => sharingDetailOf(state, id, todayInBrazil()),
    id,
  );
}

export function useReconciliations() {
  return useSelected(
    ["accounts.accounts", "balances.references", ...ledgerCollections],
    (state) => reconciliationsOf(state, todayInBrazil()),
  );
}

export function useOrganization() {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections],
    organizationOf,
  );
}

export function useRates() {
  return useSelected(accountCollections, (state) =>
    ratesOf(state, todayInBrazil()),
  );
}

/** Reads nothing: it answers from the balances the tab holds, or not at all. */
export function useRateEffect(
  typed: Parameters<typeof rateEffectOf>[1] | null,
) {
  const state = useLoadedState();
  return typed ? rateEffectOf(state, typed, todayInBrazil()) : [];
}

export function useNotificationCenter() {
  return useSelected(
    ["notifications.notifications", "notifications.preferences"],
    (state) => notificationCenterOf(state, new Date().toISOString()),
  );
}

"use client";

import { useMemo } from "react";
import { accountList } from "@/modules/accounts/read-models/accounts-page";
import { accountDetailPage } from "@/modules/accounts/read-models/account-detail";
import {
  accountViewFilter,
  type AccountView as HistoryView,
} from "@/modules/transactions/presentation/account-history";
import type { AccountRecord } from "@/modules/accounts/domain/account";
import {
  toBalanceReference,
  type StoredBalanceReference,
} from "@/modules/balances/domain/balance";
import { balanceSummaries } from "@/modules/balances/read-models/balances";
import {
  latestStatements,
  reconciliationDetailPage,
  reconciliationList,
} from "@/modules/reconciliation/read-models/reconciliations";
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
import type {
  ImportBatch,
  Label,
  SavedView,
} from "@/modules/transactions/domain/ledger";
import { filtersFromQuery } from "@/modules/transactions/presentation/filters-query";
import { ledgerQuery } from "@/modules/transactions/read-models/query";
import { ratesInOrder } from "@/modules/currencies/read-models/rates";
import { preferencesOf } from "@/modules/notifications/commands/notifications";
import type { NotificationsState } from "@/modules/notifications/domain/notifications";
import { notificationCenter } from "@/modules/notifications/read-models/notifications";
import {
  labelUsage,
  rulesInOrder,
} from "@/modules/transactions/read-models/organization";
import { entryDetailPage } from "@/modules/transactions/read-models/entry-detail";
import {
  payeeDetailPage,
  payeesPage,
  payeeSuggestions,
} from "@/modules/transactions/read-models/payees";
import { monthPurchases, type CardsState } from "@/modules/cards/domain/card";
import { viewQuerySchema } from "@/modules/cards/contracts/validation";
import {
  cardDetailPage,
  cardInvoices,
  cardPayments,
  cardsCollection,
} from "@/modules/cards/read-models/cards";
import { balancesOn } from "@/modules/balances/read-models/balances";
import {
  allCardInvoices,
  cardOverview,
} from "@/modules/cards/read-models/cards";
import {
  importBatches,
  importDetailPage,
  importsPage,
  incompleteImports,
} from "@/modules/imports/read-models/imports";
import {
  investmentsFromStored,
  type InvestmentsState,
} from "@/modules/investments/domain/state";
import {
  assetCreditFilters,
  assetDetailPage,
  investmentsHomePage,
  monthEnds,
  netWorthDates,
  netWorthScreen,
  netWorthSeriesView,
} from "@/modules/investments/read-models/investments";
import { overviewQuerySchema } from "@/modules/overview/contracts/validation";
import {
  overviewInput,
  overviewMonth,
  overviewPage,
  overviewRequests,
  overviewSummaries,
  overviewSupport,
} from "@/modules/overview/read-models/overview";
import type { PlanningState } from "@/modules/planning/domain/state";
import {
  agendaView,
  budgetsView,
  goalsView,
  liveState,
  suggestionsView,
} from "@/modules/planning/read-models/planning";
import {
  agendaPage,
  budgetsPage,
  envelopesPage,
  goalsPage,
  planningSummaryPage,
  freeToSpendOf,
  projectionPage,
  type PlanningSources,
} from "@/modules/planning/read-models/pages";
import {
  reviewCounts,
  reviewItems,
  reviewPage,
} from "@/modules/review/read-models/review";
import {
  openSharing,
  type PersonalObligation,
  type SharedExpense,
  type StoredSharing,
} from "@/modules/sharing/domain/sharing";
import {
  linkableExpenseDays,
  sharingDetailPage,
  sharingPage,
} from "@/modules/sharing/read-models/sharing";
import { spendingFacts } from "@/modules/planning/read-models/spending";
import { addDays } from "@/modules/planning/domain/calendar";
import { todayInBrazil } from "./brazil-date";
import { useLoadedState, useSyncedState } from "./synced-state";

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

/** Balance of every account, as the balances use case computes it on the server. */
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

/** Day of each account's opening balance, for the accounts already in this tab; reads nothing. */
export function useOpeningDates() {
  const state = useLoadedState();
  return new Map(
    list<StoredBalanceReference>(state, "balances.references").map(
      (reference) => [reference.id, reference.date],
    ),
  );
}

/** Labels, saved views (by name) and accounts, as the movement forms and filters need them. */
export function useLedgerSupport() {
  return useSelected(
    // Opening balances let the entry form say when a movement stays out of the balance.
    [
      "accounts.accounts",
      "balances.references",
      "ledger.labels",
      "ledger.views",
    ],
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

/** The Cards collection for a month, with the active accounts a payment can use. */
export function cardsCollectionOf(
  state: EntityState,
  month: string,
  today = todayInBrazil(),
) {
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
      .map(({ id, nickname, institutionId }) => ({
        id,
        nickname,
        institutionId,
      })),
  };
}

export function useCardsCollection(month: string) {
  return useSelected(
    cardCollections,
    (state) => cardsCollectionOf(state, month),
    month,
  );
}

const everything = [
  "accounts.accounts",
  "balances.references",
  ...ledgerCollections,
  "ledger.imports",
  "cards.cards",
  "cards.charges",
  "cards.obligations",
  "planning.budgets",
  "planning.goals",
  "planning.recurrences",
  "planning.scenarios",
  "planning.dismissals",
  "planning.envelopes",
  "investments.assets",
  "investments.declarations",
  "investments.quotes",
  "investments.incomes",
  "investments.netWorthItems",
  "investments.operations",
  "investments.events",
] as const satisfies readonly SyncCollection[];

export function planningStateOf(state: EntityState): PlanningState {
  return {
    budgets: list(state, "planning.budgets"),
    goals: list(state, "planning.goals"),
    recurrences: list(state, "planning.recurrences"),
    scenarios: list(state, "planning.scenarios"),
    dismissals: list(state, "planning.dismissals"),
    envelopes: list(state, "planning.envelopes"),
  } as PlanningState;
}
export function investmentsStateOf(state: EntityState): InvestmentsState {
  return investmentsFromStored(
    structuredClone({
      assets: list(state, "investments.assets"),
      declarations: list(state, "investments.declarations"),
      quotes: list(state, "investments.quotes"),
      incomes: list(state, "investments.incomes"),
      items: list(state, "investments.netWorthItems"),
      operations: list(state, "investments.operations"),
      events: list(state, "investments.events"),
    }) as InvestmentsState,
  );
}

/** The private home for a query string, as the overview use case computes it on the server. */
export function overviewPageOf(
  state: EntityState,
  query: string,
  today = todayInBrazil(),
) {
  const accounts = accountsOf(state);
  const ledger = ledgerStateOf(state);
  const support = overviewSupport(accounts, ledger.labels);
  const empty = { ...support, data: null, monthly: [], balance: null };
  if (!support.accounts.length) return empty;
  const parsed = overviewQuerySchema.safeParse(
    overviewInput(new URLSearchParams(query)),
  );
  if (!parsed.success) return empty;
  try {
    const plan = overviewRequests(today, parsed.data);
    const ask = (filters: unknown) =>
      ledgerQuery(ledger, accounts, filtersSchema.parse(filters));
    const cards = cardsStateOf(state);
    const payments = cardPayments(ledger.entries);
    const invoices = allCardInvoices(cards, payments, today).cards;
    const planning = planningStateOf(state);
    const summaries = balancesOf(state, today);
    const references = list<StoredBalanceReference>(
      state,
      "balances.references",
    ).map(toBalanceReference);
    const dates = monthEnds(today, plan.netWorthMonths);
    const month = overviewMonth({
      ...plan,
      today,
      current: ask(plan.current),
      before: ask(plan.before),
      cardOverview: cardOverview(cards, payments, today),
      agenda: agendaView(
        {
          live: liveState(planning, ledger.entries),
          ledger,
          cards: invoices,
          today,
        },
        plan.agenda,
      ),
      budgets: budgetsView(
        { state: planning, ledger, charges: cards.charges, today },
        { month: plan.month },
      ),
      goals: goalsView({ state: planning, ledger, summaries, today }),
      series: netWorthSeriesView({
        state: investmentsStateOf(state),
        accounts,
        cards: invoices,
        dates,
        balancesByDate: balancesOn(
          {
            accounts,
            references,
            entries: ledger.entries,
            rates: ledger.rates,
          },
          dates,
        ),
      }),
      free: freeToSpendOf(planningSourcesOf(state, today)),
      queue: reviewCounts(reviewQueue(ledger, summaries, planning)),
      purchases: parsed.data.accountIds
        ? null
        : monthPurchases(cards.charges, plan.month),
    });
    return overviewPage({
      accounts: support.accounts,
      labels: support.labels,
      month,
      history: ask(plan.history),
      summaries: overviewSummaries(
        summaries,
        support.accounts,
        parsed.data.accountIds,
      ),
    });
  } catch (error) {
    if (
      isApplicationFailure(error) &&
      ["invalid", "notFound"].includes(error.code)
    )
      return empty;
    throw error;
  }
}

/** What needs a human decision, as the review use case computes it on the server. */
function reviewQueue(
  ledger: LedgerState,
  summaries: ReturnType<typeof balancesOf>,
  planning: ReturnType<typeof planningStateOf>,
) {
  return reviewItems({
    state: ledger,
    summaries,
    incomplete: incompleteImports(ledger.imports),
    suggestions: suggestionsView(planning, ledger),
  });
}

/** The review screen, showing only `type` when it is a known review type. */
export function reviewPageOf(
  state: EntityState,
  type: string | null,
  today = todayInBrazil(),
) {
  const ledger = ledgerStateOf(state);
  return reviewPage(
    {
      items: reviewQueue(
        ledger,
        balancesOf(state, today),
        planningStateOf(state),
      ),
      accounts: accountsOf(state),
      reconciliations: ledger.reconciliations,
      entries: ledger.entries,
    },
    type,
  );
}

export function useReviewPage(type: string | null) {
  return useSelected(
    [...planningCollections, "ledger.imports"],
    (state) => reviewPageOf(state, type),
    type ?? undefined,
  );
}

export function useOverviewPage(query: string) {
  return useSelected(
    everything,
    (state) => overviewPageOf(state, query),
    query,
  );
}

const planningCollections = [
  "accounts.accounts",
  "balances.references",
  ...ledgerCollections,
  "cards.cards",
  "cards.charges",
  "cards.obligations",
  "planning.budgets",
  "planning.goals",
  "planning.recurrences",
  "planning.scenarios",
  "planning.dismissals",
  "planning.envelopes",
] as const satisfies readonly SyncCollection[];

/** The sources of the planning screens, as the planning use case reads them on the server. */
export function planningSourcesOf(
  state: EntityState,
  today = todayInBrazil(),
): PlanningSources {
  const ledger = ledgerStateOf(state);
  return {
    state: planningStateOf(state),
    ledger,
    accounts: accountsOf(state),
    summaries: balancesOf(state, today),
    invoices: allCardInvoices(
      cardsStateOf(state),
      cardPayments(ledger.entries),
      today,
    ),
    today,
  };
}

/** The planning home, as the planning use case computes it on the server. */
export function usePlanningSummary() {
  return useSelected(planningCollections, (state) =>
    planningSummaryPage(planningSourcesOf(state)),
  );
}

const planningPages = {
  agenda: agendaPage,
  budgets: budgetsPage,
  envelopes: envelopesPage,
  goals: goalsPage,
  projection: projectionPage,
} as const;
export type PlanningPage = keyof typeof planningPages;
export type PlanningPageResult<K extends PlanningPage> = ReturnType<
  (typeof planningPages)[K]
>;

/** A planning screen for a query string, as the planning use case computes it on the server. */
export function usePlanningPage<K extends PlanningPage>(
  page: K,
  query: string,
) {
  return useSelected(
    planningCollections,
    (state) =>
      planningPages[page](
        planningSourcesOf(state),
        Object.fromEntries(new URLSearchParams(query)),
      ) as PlanningPageResult<K>,
    `${page}|${query}`,
  );
}

/**
 * What was already spent, for a limit or a reserve being decided, from what this tab holds; reads
 * nothing. The planning screens are open by then, and they load every collection it comes from.
 */
export function useSpendingFacts() {
  const state = useLoadedState();
  const today = todayInBrazil();
  const key = (
    [
      "ledger.entries",
      "ledger.labels",
      "ledger.rates",
      "cards.charges",
    ] as const
  )
    .map((name) => state.revisions[name] ?? 0)
    .join();
  return useMemo(
    () =>
      spendingFacts(ledgerStateOf(state), cardsStateOf(state).charges, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, today],
  );
}

const investmentCollections = [
  "investments.assets",
  "investments.declarations",
  "investments.quotes",
  "investments.incomes",
  "investments.netWorthItems",
  "investments.operations",
  "investments.events",
] as const satisfies readonly SyncCollection[];

/** The investments home, as the investments use case computes it (without the market status). */
export function useInvestmentsHome() {
  return useSelected(investmentCollections, (state) =>
    investmentsHomePage(investmentsStateOf(state), todayInBrazil()),
  );
}

/** The net worth screen, as the investments use case computes it on the server. */
export function netWorthOf(state: EntityState, today = todayInBrazil()) {
  const ledger = ledgerStateOf(state);
  const accounts = accountsOf(state);
  return netWorthScreen({
    state: investmentsStateOf(state),
    accounts,
    summaries: balancesOf(state, today),
    cards: allCardInvoices(
      cardsStateOf(state),
      cardPayments(ledger.entries),
      today,
    ).cards,
    balancesByDate: balancesOn(
      {
        accounts,
        references: list<StoredBalanceReference>(
          state,
          "balances.references",
        ).map(toBalanceReference),
        entries: ledger.entries,
        rates: ledger.rates,
      },
      netWorthDates(today),
    ),
    today,
  });
}

const netWorthCollections = [
  ...new Set([
    ...balanceCollections,
    ...ledgerCollections,
    ...cardCollections,
    ...investmentCollections,
  ]),
];

export function useNetWorth() {
  return useSelected(netWorthCollections, (state) => netWorthOf(state));
}

/** The imports screen, as `/api/imports` answers it. */
export function useImportsPage() {
  return useSelected(
    ["accounts.accounts", "cards.cards", "ledger.imports"],
    (state) =>
      importsPage(
        importBatches(list(state, "ledger.imports")),
        accountsOf(state),
        list(state, "cards.cards"),
      ),
  );
}

/** A detail screen's answer: the page, or `missing` when the entity is not in the tenant. */
export type Detail<T> = { missing: true } | { missing: false; page: T };

/** The account detail for a history view. */
export function accountDetailOf(
  state: EntityState,
  id: string,
  view: HistoryView,
  today = todayInBrazil(),
): Detail<ReturnType<typeof accountDetailPage>> {
  const accounts = accountsOf(state);
  const account = accounts.find((item) => item.id === id);
  const summary = balancesOf(state, today).find(
    (item) => item.accountId === id,
  );
  if (!account || !summary) return { missing: true };
  const ledger = ledgerStateOf(state);
  const filter = accountViewFilter(view);
  return {
    missing: false,
    page: accountDetailPage(
      {
        account,
        summary,
        result: ledgerQuery(
          ledger,
          accounts,
          filtersSchema.parse({ accountId: id, ...filter }),
        ),
        allAccounts: accounts,
        labels: ledger.labels,
        reconciliations: ledger.reconciliations.filter(
          (item) => item.accountId === id,
        ),
        hasMovements: ledger.entries.some(
          (item) => item.accountId === id || item.destinationAccountId === id,
        ),
      },
      { id, today, view, filter },
    ),
  };
}

export function useAccountDetail(id: string, view: HistoryView) {
  return useSelected(
    ["accounts.accounts", "balances.references", ...ledgerCollections],
    (state) => accountDetailOf(state, id, view),
    `${id}|${view}`,
  );
}

/** The card detail shared by the card and charge pages. */
export function cardDetailOf(
  state: EntityState,
  id: string,
  today = todayInBrazil(),
): Detail<ReturnType<typeof cardDetailPage>> {
  const cards = cardsStateOf(state);
  if (!cards.cards.some((card) => card.id === id)) return { missing: true };
  const ledger = ledgerStateOf(state);
  return {
    missing: false,
    page: cardDetailPage(
      cardInvoices(cards, cardPayments(ledger.entries, id), id, today),
      accountsOf(state),
      ledger.labels,
    ),
  };
}

export function useCardDetail(id: string) {
  return useSelected(
    [...cardCollections, "ledger.labels"],
    (state) => cardDetailOf(state, id),
    id,
  );
}

const payeeCollections = [
  "accounts.accounts",
  "cards.cards",
  "cards.charges",
  "ledger.entries",
  "ledger.labels",
  "ledger.rates",
] as const satisfies readonly SyncCollection[];

export function payeeSourcesOf(state: EntityState) {
  const { entries, rates } = ledgerStateOf(state);
  return { entries, rates, charges: cardsStateOf(state).charges };
}

/**
 * Payees already used, from what this tab holds; reads nothing. The forms work without them, and
 * the background load brings every collection shortly after the first screen.
 */
export function usePayeeSuggestions() {
  const state = useLoadedState();
  const key = (["ledger.entries", "cards.charges"] as const)
    .map((name) => state.revisions[name] ?? 0)
    .join();
  return useMemo(
    () => payeeSuggestions(payeeSourcesOf(state)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
}

/** Every payee with its totals. */
export function usePayees() {
  return useSelected(payeeCollections, (state) =>
    payeesPage(payeeSourcesOf(state)),
  );
}

/** One payee by name, with what its records need to be shown; `payee` is null when none has it. */
export function usePayeeDetail(name: string) {
  return useSelected(
    payeeCollections,
    (state) => ({
      payee: payeeDetailPage(payeeSourcesOf(state), name),
      labels: list<Label>(state, "ledger.labels"),
      accounts: accountsOf(state),
      cards: cardsStateOf(state).cards,
    }),
    name,
  );
}

/** The movement detail; `back` is the query the person came from. */
export function entryDetailOf(
  state: EntityState,
  id: string,
  back: string,
): Detail<ReturnType<typeof entryDetailPage>> {
  try {
    return {
      missing: false,
      page: entryDetailPage(ledgerStateOf(state), accountsOf(state), id, back),
    };
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound")
      return { missing: true };
    throw error;
  }
}

export function useEntryDetail(id: string, back: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections],
    (state) => entryDetailOf(state, id, back),
    `${id}|${back}`,
  );
}

/** One import batch's detail, with its destination. */
export function importDetailOf(
  state: EntityState,
  id: string,
  query: { status?: string; fixed?: string },
): Detail<ReturnType<typeof importDetailPage>> {
  const batch = list<ImportBatch>(state, "ledger.imports").find(
    (item) => item.id === id,
  );
  if (!batch) return { missing: true };
  return {
    missing: false,
    page: importDetailPage(
      batch,
      { accounts: accountsOf(state), cards: list(state, "cards.cards") },
      query,
    ),
  };
}

export function useImportDetail(id: string, status?: string, fixed?: string) {
  return useSelected(
    ["accounts.accounts", "cards.cards", "ledger.imports"],
    (state) => importDetailOf(state, id, { status, fixed }),
    `${id}|${status ?? ""}|${fixed ?? ""}`,
  );
}

/** One asset's screen (without the market status). */
export function assetDetailOf(
  state: EntityState,
  id: string,
  today = todayInBrazil(),
): Detail<ReturnType<typeof assetDetailPage>> {
  const investments = investmentsStateOf(state);
  if (!investments.assets.some((asset) => asset.id === id))
    return { missing: true };
  const accounts = accountsOf(state);
  return {
    missing: false,
    page: assetDetailPage(
      {
        state: investments,
        accounts,
        credits: ledgerQuery(
          ledgerStateOf(state),
          accounts,
          filtersSchema.parse(assetCreditFilters),
        ).entries,
        today,
      },
      id,
    ),
  };
}

export function useAssetDetail(id: string) {
  return useSelected(
    ["accounts.accounts", ...ledgerCollections, ...investmentCollections],
    (state) => assetDetailOf(state, id),
    id,
  );
}

/** One reconciliation's screen. */
export function reconciliationDetailOf(
  state: EntityState,
  id: string,
  today = todayInBrazil(),
): Detail<ReturnType<typeof reconciliationDetailPage>> {
  try {
    return {
      missing: false,
      page: reconciliationDetailPage(
        {
          ledger: ledgerStateOf(state),
          accounts: accountsOf(state),
          references: list<StoredBalanceReference>(
            state,
            "balances.references",
          ).map(toBalanceReference),
          today,
        },
        id,
      ),
    };
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound")
      return { missing: true };
    throw error;
  }
}

export function useReconciliationDetail(id: string) {
  return useSelected(
    ["accounts.accounts", "balances.references", ...ledgerCollections],
    (state) => reconciliationDetailOf(state, id),
    id,
  );
}

/** One split or direct debt. */
export function sharingDetailOf(
  state: EntityState,
  id: string,
  today = todayInBrazil(),
): Detail<ReturnType<typeof sharingDetailPage>> {
  try {
    return {
      missing: false,
      page: sharingDetailPage(
        {
          state: sharingStateOf(state),
          accounts: accountsOf(state),
          today,
        },
        id,
      ),
    };
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound")
      return { missing: true };
    throw error;
  }
}

function sharingStateOf(state: EntityState) {
  return {
    expenses: list<StoredSharing<SharedExpense>>(state, "sharing.expenses").map(
      openSharing,
    ),
    obligations: list<StoredSharing<PersonalObligation>>(
      state,
      "sharing.obligations",
    ).map(openSharing),
  };
}

/** The sharing screen, narrowed to one person when `person` is among those involved. */
export function sharingPageOf(
  state: EntityState,
  person: string | null,
  today = todayInBrazil(),
) {
  const accounts = accountsOf(state);
  return sharingPage(
    {
      state: sharingStateOf(state),
      accounts,
      recent: ledgerQuery(
        ledgerStateOf(state),
        accounts,
        filtersSchema.parse({
          kind: "expense",
          from: addDays(today, -linkableExpenseDays),
        }),
      ).entries,
      today,
    },
    person,
  );
}

export function useSharingPage(person: string | null) {
  return useSelected(
    [
      "accounts.accounts",
      "sharing.expenses",
      "sharing.obligations",
      ...ledgerCollections,
    ],
    (state) => sharingPageOf(state, person),
    person ?? undefined,
  );
}

export function useSharingDetail(id: string) {
  return useSelected(
    ["accounts.accounts", "sharing.expenses", "sharing.obligations"],
    (state) => sharingDetailOf(state, id),
    id,
  );
}

/** The reconciliations screen: every reconciliation with its situation, accounts and balances. */
export function reconciliationsOf(state: EntityState, today = todayInBrazil()) {
  const ledger = ledgerStateOf(state);
  return {
    accounts: accountsOf(state),
    reconciliations: reconciliationList(
      ledger,
      list<StoredBalanceReference>(state, "balances.references").map(
        toBalanceReference,
      ),
    ),
    summaries: balancesOf(state, today),
    today,
  };
}

export function useReconciliations() {
  return useSelected(
    ["accounts.accounts", "balances.references", ...ledgerCollections],
    (state) => reconciliationsOf(state),
  );
}

/** Labels, rules and accounts of the organization screen, with how many records use each label. */
export function organizationOf(state: EntityState) {
  const ledger = ledgerStateOf(state);
  const accounts = accountsOf(state);
  return {
    labels: ledger.labels,
    rules: rulesInOrder(ledger.rules),
    accounts: accounts.map(({ id, nickname }) => ({ id, nickname })),
    usage: labelUsage(
      ledgerQuery(ledger, accounts, filtersSchema.parse({})).entries,
    ),
  };
}

export function useOrganization() {
  return useSelected(["accounts.accounts", ...ledgerCollections], (state) =>
    organizationOf(state),
  );
}

/** Exchange rates newest first and the accounts the rates screen relates them to. */
export function useRates() {
  return useSelected(["accounts.accounts", "ledger.rates"], (state) => ({
    rates: ratesInOrder(list(state, "ledger.rates")),
    accounts: accountsOf(state),
  }));
}

/** The notification center, as the server computes it; unsaved preferences are the defaults. */
export function notificationCenterOf(
  state: EntityState,
  now = new Date().toISOString(),
) {
  const notifications = {
    notifications: list(state, "notifications.notifications"),
    preferences: list(state, "notifications.preferences"),
  } as NotificationsState;
  return notificationCenter(
    notifications,
    preferencesOf(notifications, () => "default-preferences"),
    now,
  );
}

export function useNotificationCenter() {
  return useSelected(
    ["notifications.notifications", "notifications.preferences"],
    (state) => notificationCenterOf(state),
  );
}

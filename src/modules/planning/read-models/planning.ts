import type { z } from "zod";
import {
  categoriesInOrder,
  parentsOf as parentsOfLabels,
} from "@/modules/transactions/domain/categories";
import { sharesOf } from "@/modules/transactions/domain/shares";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import {
  dailyAccounts,
  type AccountType,
} from "@/modules/accounts/domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import {
  addMonths,
  type Charge,
  type Card,
  type Invoice,
} from "@/modules/cards/domain/card";
import { toPresentation, type FxRate } from "@/modules/currencies/domain/fx";
import {
  Money,
  entryParts,
  legs,
  type EntryDetails,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import type {
  monthQuerySchema,
  projectionQuerySchema,
  rangeSchema,
} from "../contracts/validation";
import {
  budgetMonth,
  envelopeMonth,
  unassignedMoney,
  type BudgetFacts,
} from "../domain/budget";
import {
  addDays,
  daysBetween,
  isBusinessDay,
  nextBusinessDay,
} from "../domain/calendar";
import {
  allocations,
  essentialMonthly,
  goalProgress,
  reserved,
  type Goal,
} from "../domain/goal";
import {
  cashSeries,
  compareSeries,
  freeToSpend,
  projectCash,
  projectionMovements,
  recordedIncomes,
  type Adjustment,
  type DueInvoice,
  type PendingMovement,
} from "../domain/projection";
import {
  linkCandidates,
  occurrences as occurrencesOf,
  recurrenceSignals,
  similarRecurrences,
  suggestRecurrences,
  type HistoryEntry,
  type Occurrence,
} from "../domain/recurrence";
import type { PlanningState } from "../domain/state";
import { trailAhead } from "./agenda";
import {
  byDeadline,
  projectionAccounts,
  projectionLines,
  projectionSplit,
} from "./areas";

type Ledger = Pick<LedgerState, "entries" | "labels" | "rates">;
type CardInvoices = { card: Card; invoices: Invoice[] }[];

export interface AgendaItem {
  type: "occurrence" | "invoice-due" | "invoice-closing" | "goal-deadline";
  date: string;
  effectiveDate: string;
  onBusinessDay: boolean;
  title: string;
  amount: string | null;
  kind: "income" | "expense" | null;
  status: string;
  refId: string;
  occurrence?: Occurrence;
  candidates?: {
    id: string;
    date: string;
    amount: string;
    description: string;
  }[];
}

/** A divided entry counts once per part, each in its own category. */
export function budgetEntries(
  entries: readonly EntryDetails[],
  rates: readonly FxRate[] = [],
) {
  return entries.flatMap((e) =>
    entryParts(e).flatMap((part) => {
      // Budgets are in BRL: a foreign part without a known rate cannot enter a total.
      const amount = toPresentation(
        part.amount,
        e.currency,
        e.date,
        rates,
      ).value;
      return amount === null
        ? []
        : [
            {
              date: e.date,
              amount,
              kind: e.kind,
              status: e.status,
              categoryId: part.categoryId,
              cardPayment: e.cardPayment,
            },
          ];
    }),
  );
}

/** A removed movement no longer realizes its occurrence: it returns to expected. */
export function liveState(
  state: PlanningState,
  entries: readonly { id: string }[],
): PlanningState {
  const ids = new Set(entries.map((entry) => entry.id));
  const live = structuredClone(state);
  for (const recurrence of live.recurrences)
    recurrence.links = recurrence.links.filter((link) => ids.has(link.entryId));
  return live;
}

/** Income, expenses and transfers as the history recurrences are recognized from. */
export function historyEntries(entries: Ledger["entries"]): HistoryEntry[] {
  return entries.flatMap((entry) =>
    entry.kind === "income" ||
    entry.kind === "expense" ||
    entry.kind === "transfer"
      ? [
          {
            id: entry.id,
            kind: entry.kind,
            status: entry.status,
            date: entry.date,
            amount: entry.amount,
            accountId: entry.accountId,
            description: entry.description,
            payee: entry.payee,
            cardPayment: entry.cardPayment,
          },
        ]
      : [],
  );
}

export function allOccurrences(state: PlanningState, from: string, to: string) {
  return state.recurrences.flatMap((rec) => occurrencesOf(rec, from, to));
}

const categoriesOf = (ledger: Ledger) =>
  categoriesInOrder(ledger.labels.filter((l) => l.type === "category"));
export const parentsOf = (ledger: Ledger) =>
  parentsOfLabels(categoriesOf(ledger));

// ---- budgets and envelopes ----

/** What the limits of a month are measured against. */
export function budgetFactsOf(
  {
    state,
    ledger,
    charges,
    today,
  }: {
    state: PlanningState;
    ledger: Ledger;
    charges: Charge[];
    today: string;
  },
  month: string,
): BudgetFacts {
  return {
    entries: budgetEntries(ledger.entries, ledger.rates),
    charges,
    occurrences: allOccurrences(state, `${month}-01`, `${month}-31`),
    parents: parentsOf(ledger),
    today,
  };
}

export function budgetsView(
  sources: {
    state: PlanningState;
    ledger: Ledger;
    charges: Charge[];
    today: string;
  },
  query: z.infer<typeof monthQuerySchema>,
) {
  const { state, ledger, today } = sources;
  const month = query.month ?? today.slice(0, 7);
  const facts = budgetFactsOf(sources, month);
  // Carry-over needs earlier months' recurrences only as realized history, already in the ledger.
  return {
    month,
    categories: categoriesOf(ledger),
    items: state.budgets
      .filter((b) => !b.archived)
      .map((budget) => ({ budget, result: budgetMonth(budget, month, facts) })),
    archived: state.budgets.filter((b) => b.archived),
  };
}

export function envelopesView(
  sources: {
    state: PlanningState;
    ledger: Ledger;
    charges: Charge[];
    cards: CardInvoices;
    accounts: readonly DailyAccount[];
    summaries: ProjectionSources["summaries"];
    today: string;
  },
  query: z.infer<typeof monthQuerySchema>,
) {
  const { state, ledger, charges, today } = sources;
  const month = query.month ?? today.slice(0, 7);
  const facts = {
    entries: budgetEntries(ledger.entries, ledger.rates),
    charges,
    parents: parentsOf(ledger),
    today,
  };
  const active = state.envelopes.filter((item) => !item.archived);
  return {
    month,
    categories: categoriesOf(ledger),
    unassigned: unassignedMoney({
      accounts: dailyBalances(sources),
      reservations: reservationsOf(state),
      invoices: sources.cards.flatMap(({ invoices }) => invoices),
      envelopes: active,
      facts,
    }),
    items: active.map((envelope) => ({
      envelope,
      result: envelopeMonth(envelope, month, facts),
    })),
    archived: state.envelopes.filter((item) => item.archived),
  };
}

// ---- recurrences, agenda and suggestions ----

export function recurrencesView(state: PlanningState, today: string) {
  return state.recurrences.map((recurrence) => ({
    recurrence,
    next:
      occurrencesOf(recurrence, today, addDays(today, 800)).find(
        (o) => o.status === "expected",
      ) ?? null,
  }));
}

export function suggestionsView(state: PlanningState, ledger: Ledger) {
  return suggestRecurrences(
    historyEntries(ledger.entries),
    state.recurrences,
    state.dismissals,
  );
}

/** Hypotheses for review; nothing is concluded about whether a service is used. */
export function recurrenceInsightsView(live: PlanningState, ledger: Ledger) {
  const dismissed = new Set(live.dismissals.map((item) => item.key));
  return {
    signals: recurrenceSignals(
      live.recurrences,
      historyEntries(ledger.entries),
    ).filter((signal) => !dismissed.has(signal.key)),
    similar: similarRecurrences(live.recurrences).filter(
      (pair) => !dismissed.has(pair.key),
    ),
  };
}

/** Calendar of expected income and bills, card closings/dues and goal deadlines. */
export function agendaView(
  sources: {
    live: PlanningState;
    ledger: Ledger;
    cards: CardInvoices;
    today: string;
  },
  query: z.infer<typeof rangeSchema>,
) {
  const { live: state, ledger, cards, today } = sources;
  const from = query.from ?? today;
  const to = query.to ?? addDays(from, 60);
  if (daysBetween(from, to) > 366) throw new ApplicationFailure("invalid");
  const entries = historyEntries(ledger.entries);
  const items: AgendaItem[] = [];
  for (const occurrence of allOccurrences(state, from, to)) {
    if (occurrence.status === "skipped") continue;
    items.push({
      type: "occurrence",
      date: occurrence.date,
      effectiveDate: occurrence.effectiveDate,
      onBusinessDay: occurrence.onBusinessDay,
      title: occurrence.name,
      // Once paid, what counts is what really left the account, not what the series expected.
      amount:
        entries.find((entry) => entry.id === occurrence.entryId)?.amount ??
        occurrence.amount,
      kind: occurrence.kind,
      status: occurrence.status,
      refId: occurrence.recurrenceId,
      occurrence,
      candidates:
        occurrence.status === "expected" && occurrence.date <= addDays(today, 5)
          ? linkCandidates(occurrence, entries).map((e) => ({
              id: e.id,
              date: e.date,
              amount: e.amount,
              description: e.description,
            }))
          : undefined,
    });
  }
  for (const { card, invoices } of cards)
    for (const invoice of invoices) {
      if (invoice.items.length === 0 && invoice.payments.length === 0) continue;
      if (invoice.closing >= from && invoice.closing <= to)
        items.push({
          type: "invoice-closing",
          date: invoice.closing,
          effectiveDate: invoice.closing,
          onBusinessDay: true,
          title: card.nickname,
          amount: invoice.total,
          kind: null,
          status: invoice.status,
          refId: card.id,
        });
      if (
        invoice.due >= from &&
        invoice.due <= to &&
        new Money(invoice.outstanding).gt(0)
      )
        items.push({
          type: "invoice-due",
          date: invoice.due,
          effectiveDate: isBusinessDay(invoice.due)
            ? invoice.due
            : nextBusinessDay(invoice.due),
          onBusinessDay: isBusinessDay(invoice.due),
          title: card.nickname,
          amount: invoice.outstanding,
          kind: "expense",
          status: invoice.status,
          refId: card.id,
        });
    }
  for (const goal of state.goals)
    if (
      goal.status === "active" &&
      goal.deadline &&
      goal.deadline >= from &&
      goal.deadline <= to
    )
      items.push({
        type: "goal-deadline",
        date: goal.deadline,
        effectiveDate: goal.deadline,
        onBusinessDay: true,
        title: goal.name,
        amount: goalProgress(goal, today, null).remaining,
        kind: null,
        status: "deadline",
        refId: goal.id,
      });
  items.sort(
    (a, b) =>
      a.effectiveDate.localeCompare(b.effectiveDate) ||
      a.title.localeCompare(b.title),
  );
  return { from, to, items };
}

// ---- goals ----

export function goalsView(sources: {
  state: PlanningState;
  ledger: Ledger;
  summaries: readonly Pick<BalanceSummary, "accountId" | "presentation">[];
  today: string;
}) {
  const { state, ledger, summaries, today } = sources;
  const balances = new Map(summaries.map((b) => [b.accountId, b.presentation]));
  const entries = budgetEntries(ledger.entries, ledger.rates);
  const base = (goal: Goal) =>
    essentialMonthly(entries, new Set(goal.essentialCategoryIds), today);
  return {
    today,
    items: state.goals
      .filter((g) => g.status !== "archived")
      .map((goal) => ({
        goal,
        progress: goalProgress(goal, today, base(goal)),
      })),
    archived: state.goals.filter((g) => g.status === "archived"),
    allocations: allocations(
      state.goals.filter((g) => g.status === "active"),
      balances,
    ),
    totalReserved: state.goals
      .reduce((sum, g) => sum.plus(reserved(g)), new Money(0))
      .toFixed(2),
  };
}

// ---- projection and scenarios ----

export interface ProjectionSources {
  live: PlanningState;
  ledger: Ledger;
  cards: CardInvoices;
  accounts: readonly { id: string; nickname: string; archived: boolean }[];
  summaries: readonly Pick<BalanceSummary, "accountId" | "presentation">[];
  today: string;
}

/**
 * Unpaid invoices and what is recorded and not yet in a balance: pending movements, and the ones
 * posted for a day ahead. In the presentation currency.
 */
export function dueMovements({
  ledger,
  cards,
  today,
}: Pick<ProjectionSources, "ledger" | "cards" | "today">) {
  const invoices: DueInvoice[] = cards.flatMap(({ card, invoices: list }) =>
    list
      .filter((i) => i.items.length > 0 && new Money(i.outstanding).gt(0))
      .map((i) => ({
        cardId: card.id,
        cycle: i.cycle,
        due: i.due,
        outstanding: i.outstanding,
        accountId: card.payAccountId,
      })),
  );
  const pending: PendingMovement[] = ledger.entries.flatMap((e) =>
    legs(e).flatMap((leg) => {
      if (e.status !== "pending" && leg.date <= today) return [];
      const amount = toPresentation(
        leg.amount,
        leg.currency,
        leg.date,
        ledger.rates,
      ).value;
      return amount === null
        ? []
        : [
            {
              accountId: leg.accountId,
              date: leg.date,
              amount,
              name: e.description,
              income: e.kind === "income" && e.status === "posted",
              counterpartId:
                e.kind === "transfer"
                  ? leg.accountId === e.accountId
                    ? e.destinationAccountId
                    : e.accountId
                  : null,
            },
          ];
    }),
  );
  return { invoices, pending };
}
const reservationsOf = (state: PlanningState) =>
  state.goals.map((g) => ({
    accountId: g.accountId,
    amount: reserved(g).toFixed(2),
  }));

interface DailyAccount {
  id: string;
  nickname: string;
  type: AccountType;
  archived: boolean;
}
/** The accounts of everyday money, with what each one has. */
const dailyBalances = ({
  accounts,
  summaries,
}: {
  accounts: readonly DailyAccount[];
  summaries: ProjectionSources["summaries"];
}) =>
  accounts
    .filter((a) => !a.archived && dailyAccounts.has(a.type))
    .map((a) => ({
      id: a.id,
      name: a.nickname,
      balance:
        summaries.find((s) => s.accountId === a.id)?.presentation ?? null,
    }));

/** An income further than this is no reference for the days ahead. */
const incomeHorizon = 45;

export function freeToSpendView(
  sources: Omit<ProjectionSources, "accounts"> & {
    accounts: readonly DailyAccount[];
  },
) {
  const { live, today } = sources;
  const horizon = addDays(today, incomeHorizon);
  const occurrences = allOccurrences(live, today, horizon);
  const due = dueMovements(sources);
  const hasIncome = [...occurrences, ...recordedIncomes(due.pending)].some(
    (o) =>
      o.kind === "income" &&
      o.status === "expected" &&
      o.effectiveDate > today &&
      o.effectiveDate <= horizon,
  );
  const free = freeToSpend({
    today,
    withoutIncome: hasIncome ? horizon : addDays(today, 30),
    accounts: dailyBalances(sources),
    occurrences,
    ...due,
    reservations: reservationsOf(live),
  });
  return (
    free && {
      ...free,
      /** The balance split into what is already committed and what is left. */
      shares: sharesOf(
        {
          invoices: free.invoices,
          bills: free.bills,
          reserved: free.reserved,
          amount: free.amount,
        },
        free.balance,
      ),
    }
  );
}

/** At most this many parts are written one by one; more than that are added by kind. */
const listedDues = 3;

/** One line of the account from what there is to what is free. */
export interface FreeLine {
  key: string;
  kind: "invoice" | "bill" | "pending" | "reserved";
  /** Card, recurrence or account; null for a sum of several. */
  refId: string | null;
  name: string | null;
  institutionId: string | null;
  /** Null for a sum over several dates. */
  date: string | null;
  count: number;
  amount: string;
}

/** What is taken from the balance, in reading order: with the balance it closes to what is free. */
export function freeLines(
  free: Pick<
    NonNullable<ReturnType<typeof freeToSpendView>>,
    "dues" | "reserved"
  >,
  cards: readonly {
    id: string;
    nickname: string;
    institutionId: string | null;
  }[],
): FreeLine[] {
  const cardOf = (id: string) => cards.find((card) => card.id === id);
  const dues =
    free.dues.length <= listedDues
      ? free.dues.map((due, index): FreeLine => {
          const card = due.kind === "invoice" ? cardOf(due.refId) : undefined;
          return {
            key: `${due.kind}-${due.refId}-${index}`,
            kind: due.kind,
            refId: due.refId,
            name: card?.nickname ?? due.name,
            institutionId: card?.institutionId ?? null,
            date: due.date,
            count: 1,
            amount: due.amount,
          };
        })
      : (["invoice", "bill", "pending"] as const).flatMap((kind) => {
          const of = free.dues.filter((due) => due.kind === kind);
          return of.length
            ? [
                {
                  key: kind,
                  kind,
                  refId: null,
                  name: null,
                  institutionId: null,
                  date: null,
                  count: of.length,
                  amount: of
                    .reduce((sum, due) => sum.plus(due.amount), new Money(0))
                    .toFixed(2),
                },
              ]
            : [];
        });
  return new Money(free.reserved).isZero()
    ? dues
    : [
        ...dues,
        {
          key: "reserved",
          kind: "reserved",
          refId: null,
          name: null,
          institutionId: null,
          date: null,
          count: 1,
          amount: free.reserved,
        },
      ];
}

/** Cash projection until the next income (or a chosen date), from what is already known. */
export function projectionView(
  sources: ProjectionSources,
  query: z.infer<typeof projectionQuerySchema>,
) {
  const { live: state, summaries, today } = sources;
  const accounts = sources.accounts.filter((a) => !a.archived);
  const horizon = addDays(today, 366);
  const all = allOccurrences(state, today, horizon);
  const { invoices, pending } = dueMovements(sources);
  const nextIncome = [...all, ...recordedIncomes(pending)]
    .filter(
      (o) =>
        o.kind === "income" &&
        o.status === "expected" &&
        o.effectiveDate > today,
    )
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))[0];
  const until = query.until ?? nextIncome?.effectiveDate ?? addDays(today, 30);
  if (until < today || daysBetween(today, until) > 366)
    throw new ApplicationFailure("invalid");
  const movements = projectionMovements({
    today,
    until,
    occurrences: all,
    invoices,
    pending,
  });
  const result = projectCash({
    today,
    until,
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.nickname,
      // Foreign accounts enter by their converted value; without a rate they limit the figure.
      balance:
        summaries.find((s) => s.accountId === a.id)?.presentation ?? null,
    })),
    occurrences: all,
    invoices,
    pending,
    reservations: reservationsOf(state),
    deductReservations: query.deductReservations !== "false",
  });
  return {
    today,
    automaticUntil: !query.until,
    nextIncome: nextIncome?.effectiveDate ?? null,
    deductReservations: query.deductReservations !== "false",
    projection: result,
    /** From today's balance to the projected one, written line by line. */
    lines: projectionLines(movements),
    split: projectionSplit(result.consolidated),
    /** The same movements on their days; it ends at `split.subtotal`, before what goals keep. */
    trail:
      result.consolidated.balance === null
        ? null
        : trailAhead(
            {
              balance: result.consolidated.balance,
              // The sum takes what moves an archived account too.
              accountIds: sources.accounts.map(({ id }) => id),
            },
            {
              occurrences: all,
              // An invoice already due is not part of the sum.
              invoices: invoices.filter(({ due }) => due >= today),
              pending,
              cards: sources.cards.map(({ card }) => card),
            },
            { today, days: daysBetween(today, until) },
          ),
    accounts: projectionAccounts(result.accounts, movements),
  };
}

export function scenariosView(state: PlanningState) {
  return {
    active: state.scenarios.filter((s) => !s.archived),
    archived: state.scenarios.filter((s) => s.archived),
  };
}

/** Runs a saved scenario or an unsaved draft against the same base. Never writes a movement. */
export function scenarioRun(
  sources: ProjectionSources,
  scenario: { name: string; horizon: number; adjustments: Adjustment[] },
) {
  const { live, summaries, cards, today } = sources;
  const accounts = sources.accounts.filter((a) => !a.archived);
  const month = today.slice(0, 7);
  const months = Array.from({ length: scenario.horizon }, (_, i) =>
    addMonths(month, i),
  );
  const end = `${months.at(-1)}-31`;
  const occurrences = allOccurrences(live, today, end);
  const known = summaries.filter(
    (s) =>
      accounts.some((a) => a.id === s.accountId) && s.presentation !== null,
  );
  const complete = known.length === accounts.length && known.length > 0;
  const startBalance = complete
    ? known
        .reduce((sum, s) => sum.plus(s.presentation!), new Money(0))
        .toFixed(2)
    : null;
  const invoicesByMonth: Record<string, string> = {};
  for (const { invoices } of cards)
    for (const invoice of invoices) {
      if (invoice.items.length === 0 || !new Money(invoice.outstanding).gt(0))
        continue;
      const key = invoice.due.slice(0, 7);
      if (invoice.due < today) continue;
      invoicesByMonth[key] = new Money(invoicesByMonth[key] ?? "0")
        .plus(invoice.outstanding)
        .toFixed(2);
    }
  // Posted for days ahead: the balance of today does not have them. Transfers change no total.
  const recorded = dueMovements({
    ...sources,
    ledger: {
      ...sources.ledger,
      entries: sources.ledger.entries.filter(
        (e) => e.kind !== "transfer" && e.status === "posted",
      ),
    },
  }).pending;
  const baseline = cashSeries({
    recorded,
    startBalance,
    months,
    occurrences,
    invoicesByMonth,
    adjustments: [],
  });
  const simulated = cashSeries({
    recorded,
    startBalance,
    months,
    occurrences,
    invoicesByMonth,
    adjustments: scenario.adjustments,
  });
  return {
    name: scenario.name,
    months,
    baseline,
    scenario: simulated,
    comparison: compareSeries(baseline, simulated),
    // Premises the user can review and change; nothing here is observed history.
    premises: {
      recurrencesOnly: true,
      startBalanceKnown: startBalance !== null,
      creditLimitIgnored: true,
      adjustments: scenario.adjustments,
    },
  };
}

/** Only the values and rows shown on the planning home; detail remains in each area. */
export function planningSummary(views: {
  goals: ReturnType<typeof goalsView>;
  budgets: ReturnType<typeof budgetsView>;
  free: ReturnType<typeof freeToSpendView>;
}) {
  const { goals, budgets, free } = views;
  // The limit of everything is on its own page; here it only stands in when there is no other.
  const limits = byAttention(budgets);
  const categories = limits.filter(({ budget }) => budget.categoryId !== null);
  return {
    free,
    goals: byDeadline(
      goals.items.filter(({ goal }) => goal.status === "active"),
    )
      .slice(0, 5)
      .map(({ goal, progress }) => ({
        id: goal.id,
        name: goal.name,
        percent: progress.percent,
      })),
    limits: (categories.length ? categories : limits)
      .slice(0, 5)
      .map(({ budget, result }) => ({
        id: budget.id,
        name: budget.name,
        categoryId: budget.categoryId,
        realized: result.realized,
        projected: result.projected,
        available: result.available,
        cap: result.cap,
        exceeded: result.exceeded,
        percent: result.percent,
        state: result.state,
        shares: budgetShares(result),
      })),
  };
}

/** The limits screen needs category names and editable budgets, not full label records. */
export function budgetsPageView(view: ReturnType<typeof budgetsView>) {
  return {
    ...view,
    items: byAttention(view).map((item) => ({
      ...item,
      shares: budgetShares(item.result),
    })),
    alerts: {
      over: view.items.filter((item) => item.result.state === "over").length,
      alert: view.items.filter((item) => item.result.state === "alert").length,
    },
    categories: view.categories.map(({ id, name }) => ({ id, name })),
    archived: view.archived.map(({ id, version, name }) => ({
      id,
      version,
      name,
    })),
  };
}

export function envelopesPageView(view: ReturnType<typeof envelopesView>) {
  return {
    ...view,
    categories: view.categories.map(({ id, name }) => ({ id, name })),
    items: view.items.map(({ envelope, result }) => ({
      envelope: {
        id: envelope.id,
        version: envelope.version,
        name: envelope.name,
        categoryIds: envelope.categoryIds,
      },
      result,
    })),
    archived: view.archived.map(({ id, version, name }) => ({
      id,
      version,
      name,
    })),
  };
}

export function goalsPageView<
  A extends { id: string; nickname: string; archived: boolean },
>(
  view: ReturnType<typeof goalsView>,
  accounts: A[],
  ledger: Pick<LedgerState, "labels">,
) {
  const categories = ledger.labels
    .filter((label) => label.type === "category")
    .map(({ id, name }) => ({ id, name }));
  const withoutContributions = (goal: Goal) => ({
    id: goal.id,
    version: goal.version,
    status: goal.status,
    kind: goal.kind,
    name: goal.name,
    target: goal.target,
    deadline: goal.deadline,
    priority: goal.priority,
    accountId: goal.accountId,
    categoryId: goal.categoryId,
    emergencyMonths: goal.emergencyMonths,
    essentialCategoryIds: goal.essentialCategoryIds,
    essentialMonthly: goal.essentialMonthly,
  });
  return {
    view: {
      today: view.today,
      items: view.items.map(({ goal, progress }) => ({
        goal: withoutContributions(goal),
        progress,
      })),
      archived: view.archived.map(withoutContributions),
      allocations: view.allocations.map((item) => ({
        ...item,
        share: sharesOf({ reserved: item.reserved }, item.balance ?? undefined)
          .reserved,
      })),
      totalReserved: view.totalReserved,
    },
    accounts,
    categories,
  };
}

/** Sizes of the budget bar: spent, expected and the limit plus its carry-over. */
export const budgetShares = (
  result: Pick<
    ReturnType<typeof budgetMonth>,
    "realized" | "committed" | "available" | "projected"
  >,
) => {
  const cap = new Money(result.available).plus(result.projected).toFixed(2);
  return {
    ...sharesOf(
      { realized: result.realized, committed: result.committed },
      cap,
    ),
    /** Where the limit is on the bar: its end, or before it once spending goes past. */
    limit: sharesOf({ cap }, result.projected).cap,
  };
};

const severity = { over: 0, alert: 1, ok: 2 } as const;
/** What needs attention first; among equals, the one closest to its limit. */
export const byAttention = (
  view: Pick<ReturnType<typeof budgetsView>, "items">,
) =>
  [...view.items].sort(
    (a, b) =>
      severity[a.result.state] - severity[b.result.state] ||
      b.result.percent - a.result.percent,
  );

/** Totals of the envelopes of a month, and whether more was assigned than there is. */
export function envelopesTotals(
  view: Pick<ReturnType<typeof envelopesView>, "unassigned"> & {
    items: { result: ReturnType<typeof envelopeMonth> }[];
  },
) {
  const sum = (pick: (r: ReturnType<typeof envelopeMonth>) => string) =>
    view.items
      .reduce((total, { result }) => total.plus(pick(result)), new Money(0))
      .toFixed(2);
  return {
    assigned: sum((r) => r.assigned),
    spent: sum((r) => r.spent),
    available: sum((r) => r.available),
    overAssigned: new Money(view.unassigned?.amount ?? 0).isNegative(),
  };
}

/**
 * How much of what an envelope had (carry plus assigned) was spent, as a whole percentage for the
 * progress bar. Spending with nothing assigned shows as full.
 */
export function envelopeProgress(result: ReturnType<typeof envelopeMonth>) {
  const base = new Money(result.carry).plus(result.assigned);
  const available = new Money(result.available);
  const percent = base.gt(0)
    ? Number(new Money(result.spent).div(base).times(100).toFixed(0))
    : new Money(result.spent).gt(0)
      ? 100
      : 0;
  return {
    over: available.isNegative(),
    /** Everything it had to spend: what came from the month before and what it received. */
    had: base.toFixed(2),
    /** What is left of it, in percent, for a bar that empties as the money goes. */
    left: Math.min(Math.max(100 - percent, 0), 100),
    percent,
    /** How far past what it had, without a sign; null within it. */
    exceeded: available.isNegative() ? available.abs().toFixed(2) : null,
  };
}

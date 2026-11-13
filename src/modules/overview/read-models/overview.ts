import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { cardOverview as cardOverviewOf } from "@/modules/cards/read-models/cards";
import { addMonths, daysInMonth } from "@/modules/cards/domain/card";
import { addDays } from "@/modules/planning/domain/calendar";
import type {
  agendaView,
  budgetsView,
  goalsView,
} from "@/modules/planning/read-models/planning";
import { Money } from "@/modules/transactions/domain/ledger";
import type { ledgerQuery } from "@/modules/transactions/read-models/query";

type Query = ReturnType<typeof ledgerQuery>;

/**
 * The month being looked at and the period it is compared with. A month in progress is compared
 * with the same days of the previous one, never its whole.
 */
export function monthPeriods(today: string, chosen?: string) {
  const month = chosen ?? today.slice(0, 7);
  const inProgress = month === today.slice(0, 7);
  const lastDay = daysInMonth(month);
  const untilDay = inProgress ? Number(today.slice(8, 10)) : lastDay;
  const previous = addMonths(month, -1);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    month,
    inProgress,
    period: { from: `${month}-01`, to: `${month}-${pad(untilDay)}` },
    reference: {
      from: `${previous}-01`,
      to: `${previous}-${pad(Math.min(untilDay, daysInMonth(previous)))}`,
    },
  };
}

/** Difference to the reference period, and its percentage when the reference is not zero. */
export function change(now?: string, then?: string) {
  if (now === undefined || then === undefined) return null;
  const base = new Money(then);
  return {
    amount: new Money(now).minus(base).toFixed(2),
    percent: base.isZero()
      ? null
      : new Money(now).minus(base).div(base.abs()).times(100).toFixed(1),
  };
}

/** The month in one place (RF-06). Every number comes from the read model of its own area. */
export function overviewMonth<
  Q,
  P extends { date: string; total: string; limitations: readonly unknown[] },
>(
  parts: ReturnType<typeof monthPeriods> & {
    today: string;
    current: Query;
    before: Query;
    cardOverview: ReturnType<typeof cardOverviewOf>;
    agenda: ReturnType<typeof agendaView>;
    budgets: ReturnType<typeof budgetsView>;
    goals: ReturnType<typeof goalsView>;
    series: readonly P[];
    queue: Q;
  },
) {
  const {
    month,
    today,
    period,
    reference,
    inProgress,
    current,
    before,
    cardOverview,
    agenda,
    budgets,
    goals,
    series,
    queue,
  } = parts;
  const overall = budgets.items.find(
    ({ budget }) => budget.categoryId === null,
  );
  return {
    month,
    today,
    period,
    reference,
    inProgress,
    totals: current.totals,
    referenceTotals: before.totals,
    comparison: {
      income: change(current.totals?.income, before.totals?.income),
      expense: change(current.totals?.expense, before.totals?.expense),
      result: change(current.totals?.result, before.totals?.result),
    },
    merchants: current.merchants,
    categories: current.charts.categories.slice(0, 5),
    unconverted: current.unconverted.length,
    invoices: cardOverview.map((item) => ({
      cardId: item.card.id,
      nickname: item.card.nickname,
      institutionId: item.card.institutionId,
      open: item.open
        ? {
            total: item.open.total,
            due: item.open.due,
            cycle: item.open.cycle,
          }
        : null,
      pending: item.pending.map((invoice) => ({
        cycle: invoice.cycle,
        outstanding: invoice.outstanding,
        due: invoice.due,
        status: invoice.status,
      })),
    })),
    agenda: agenda.items.slice(0, 8).map((item) => ({
      type: item.type,
      date: item.effectiveDate,
      title: item.title,
      amount: item.amount,
      kind: item.kind,
      status: item.status,
    })),
    budget: overall
      ? {
          name: overall.budget.name,
          limit: overall.result.limit,
          available: overall.result.available,
          percent: overall.result.percent,
          state: overall.result.state,
        }
      : null,
    goals: goals.items.slice(0, 3).map((item) => ({
      id: item.goal.id,
      name: item.goal.name,
      percent: item.progress.percent,
      remaining: item.progress.remaining,
    })),
    netWorth: series.map((point) => ({
      date: point.date,
      total: point.total,
      limited: point.limitations.length > 0,
    })),
    review: queue,
  };
}

/** The private home: the visible summaries of the month, not whole ledger results. */
export function overviewPage<
  A extends { id: string },
  L,
  Q,
  P extends { date: string; total: string; limitations: readonly unknown[] },
>(parts: {
  accounts: A[];
  labels: L[];
  month: ReturnType<typeof overviewMonth<Q, P>>;
  history: Query;
  summaries: readonly BalanceSummary[];
}) {
  const { accounts, labels, month, history, summaries } = parts;
  const calculated = summaries.filter(
    (summary) => summary.presentation !== null,
  );
  const invoiceRows = month.invoices
    .flatMap((card) => [
      ...card.pending.map((invoice) => ({
        cardId: card.cardId,
        nickname: card.nickname,
        institutionId: card.institutionId,
        cycle: invoice.cycle,
        amount: invoice.outstanding,
        due: invoice.due,
        status: invoice.status as string,
      })),
      ...(card.open
        ? [
            {
              cardId: card.cardId,
              nickname: card.nickname,
              institutionId: card.institutionId,
              cycle: card.open.cycle,
              amount: card.open.total,
              due: card.open.due,
              status: "open",
            },
          ]
        : []),
    ])
    .sort((a, b) => a.due.localeCompare(b.due));
  return {
    accounts,
    labels,
    data: {
      month: month.month,
      today: month.today,
      period: month.period,
      reference: month.reference,
      inProgress: month.inProgress,
      totals: month.totals
        ? {
            income: month.totals.income,
            expense: month.totals.expense,
            result: month.totals.result,
          }
        : null,
      comparison: month.comparison,
      unconverted: month.unconverted,
      invoices: {
        hasCards: month.invoices.length > 0,
        more: Math.max(0, invoiceRows.length - 5),
        rows: invoiceRows.slice(0, 5),
      },
      agenda: month.agenda
        .filter((item) => !item.type.startsWith("invoice"))
        .slice(0, 5)
        .map(({ type, date, title, amount, kind }) => ({
          type,
          date,
          title,
          amount,
          kind,
        })),
      review: month.review,
      budget: month.budget
        ? {
            limit: month.budget.limit,
            available: month.budget.available,
            percent: month.budget.percent,
            state: month.budget.state,
          }
        : null,
      goals: month.goals.map(({ id, name, percent }) => ({
        id,
        name,
        percent,
      })),
      netWorth: month.netWorth,
      categories: month.categories.map(({ categoryId, name, amount }) => ({
        categoryId,
        name,
        amount,
      })),
      merchants: month.merchants.map(({ name, amount, count }) => ({
        name,
        amount,
        count,
      })),
    },
    monthly: history.charts.monthly.map((point) => ({
      month: point.month,
      income: point.income,
      expense: point.expense,
      hasIncome: point.incomeIds.length > 0,
      hasExpense: point.expenseIds.length > 0,
    })),
    balance: {
      knownCount: calculated.length,
      total: calculated.length
        ? calculated
            .reduce(
              (sum, summary) => sum.plus(summary.presentation!),
              new Money(0),
            )
            .toFixed(2)
        : null,
      missing: summaries.length - calculated.length,
      beforeReference: summaries.reduce(
        (sum, summary) => sum + summary.movementsBeforeReference,
        0,
      ),
    },
  };
}

/** Width of each category bar as a share of the largest one, in percent (graphic scale only). */
export function shareOfLargest(items: readonly { amount: string }[]) {
  const largest = items.reduce(
    (max, item) => (new Money(item.amount).gt(max) ? item.amount : max),
    "0",
  );
  return (amount: string) =>
    new Money(largest).gt(0)
      ? new Money(amount).div(largest).times(100).toNumber()
      : 0;
}

/**
 * What the home reads from each area for a month and account filter: the month and the same days
 * of the previous one, six months of history, the next two weeks of agenda, the month's budgets and
 * six months of net worth.
 */
export function overviewRequests(
  today: string,
  query: { month?: string; accountIds?: string[] },
) {
  const periods = monthPeriods(today, query.month);
  const filter = query.accountIds ? { accountIds: query.accountIds } : {};
  const accountIds = query.accountIds ?? [];
  return {
    ...periods,
    current: { ...periods.period, ...filter },
    before: { ...periods.reference, ...filter },
    history: {
      from: `${addMonths(periods.month, -5)}-01`,
      to: periods.period.to,
      ...(accountIds.length ? { accountIds } : {}),
    },
    agenda: { from: today, to: addDays(today, 14) },
    netWorthMonths: 6,
  };
}

/** Balances of the accounts shown on the home, within the account filter. */
export function overviewSummaries<S extends { accountId: string }>(
  summaries: readonly S[],
  accounts: readonly { id: string }[],
  accountIds: readonly string[] = [],
) {
  return summaries.filter(
    (summary) =>
      accounts.some((account) => account.id === summary.accountId) &&
      (!accountIds.length || accountIds.includes(summary.accountId)),
  );
}

/** Active accounts and labels the home's filters and forms need. */
export function overviewSupport<
  A extends {
    id: string;
    nickname: string;
    currency: string;
    archived: boolean;
  },
  L extends {
    id: string;
    name: string;
    type: string;
    icon: string;
    parentId: string | null;
  },
>(accounts: readonly A[], labels: readonly L[]) {
  const active = accounts
    .filter((account) => !account.archived)
    .map(
      ({
        id,
        nickname,
        currency,
      }): Pick<A, "id" | "nickname" | "currency"> => ({
        id,
        nickname,
        currency,
      }),
    );
  return {
    accounts: active,
    labels: active.length
      ? labels.map(
          ({
            id,
            name,
            type,
            icon,
            parentId,
          }): Pick<L, "id" | "name" | "type" | "icon" | "parentId"> => ({
            id,
            name,
            type,
            icon,
            parentId,
          }),
        )
      : [],
  };
}

/** The home's query string as the overview input: one month, and accounts from either key. */
export function overviewInput(params: URLSearchParams) {
  const months = params.getAll("month");
  const accountIds = [
    ...new Set([...params.getAll("accountIds"), ...params.getAll("accountId")]),
  ];
  return {
    ...(months.length === 1 && months[0] ? { month: months[0] } : {}),
    ...(accountIds.length ? { accountIds } : {}),
  };
}

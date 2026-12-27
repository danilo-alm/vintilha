import { categoryGroups } from "@/modules/transactions/domain/categories";
import {
  balancesOn,
  type BalanceSources,
} from "@/modules/balances/read-models/balances";
import { balanceTrail, freeTrail } from "@/modules/balances/read-models/trail";
import {
  dailyAccounts,
  type AccountType,
} from "@/modules/accounts/domain/account";
import { withCardSpending, type Charge } from "@/modules/cards/domain/card";
import { purchasesBetween } from "@/modules/cards/read-models/cards";
import {
  budgetShares,
  byAttention,
  freeLines,
  type AgendaItem,
  type budgetsView,
  type freeToSpendView,
  type goalsView,
} from "@/modules/planning/read-models/planning";
import { toPresentation, type FxRate } from "@/modules/currencies/domain/fx";
import type { ReviewItem } from "@/modules/review/domain/review";
import {
  entryParts,
  Money,
  normalized,
  type Entry,
} from "@/modules/transactions/domain/ledger";
import { shareOfLargest } from "@/modules/transactions/domain/shares";
import { change, type monthPeriods } from "./overview";

type Account = {
  id: string;
  nickname: string;
  institutionId: string | null;
  type: AccountType;
  archived: boolean;
};
interface Spent {
  key: string | null;
  amount: string;
}

/**
 * What was spent, by key, wherever it was paid: what left the accounts and what went on the cards
 * on the day of the purchase. The largest first.
 */
export function spentBy(accounts: readonly Spent[], cards: readonly Spent[]) {
  const totals = new Map<
    string | null,
    Record<"accounts" | "cards", InstanceType<typeof Money>>
  >();
  const add = (list: readonly Spent[], side: "accounts" | "cards") => {
    for (const { key, amount } of list) {
      const now = totals.get(key) ?? {
        accounts: new Money(0),
        cards: new Money(0),
      };
      now[side] = now[side].plus(amount);
      totals.set(key, now);
    }
  };
  add(accounts, "accounts");
  add(cards, "cards");
  const items = [...totals]
    .map(([key, value]) => ({
      key,
      accounts: value.accounts.toFixed(2),
      cards: value.cards.toFixed(2),
      amount: value.accounts.plus(value.cards).toFixed(2),
    }))
    .filter(({ amount }) => new Money(amount).gt(0))
    .sort((a, b) => new Money(b.amount).comparedTo(a.amount));
  const share = shareOfLargest(items);
  return items.map((item) => ({
    ...item,
    shares: { accounts: share(item.accounts), cards: share(item.cards) },
  }));
}

/** Rows of a ranking on the home; the rest is one step away. */
const shown = 6;
const attention = 2;

/**
 * The home (D-80): what is free and the trail that leads there, what comes next, the month with
 * accounts and cards together, and what asks for a look. Areas calculate; this only puts together.
 */
export function homeView(sources: {
  today: string;
  periods: ReturnType<typeof monthPeriods>;
  accounts: readonly Account[];
  accountIds: readonly string[];
  balances: BalanceSources;
  entries: readonly Entry[];
  rates: readonly FxRate[];
  labels: readonly {
    id: string;
    name: string;
    icon: string;
    parentId: string | null;
  }[];
  cards: readonly {
    id: string;
    nickname: string;
    institutionId: string | null;
  }[];
  charges: readonly Charge[];
  overdue: readonly {
    cardId: string;
    due: string;
    amount: string;
  }[];
  free: ReturnType<typeof freeToSpendView>;
  agenda: readonly AgendaItem[];
  budgets: ReturnType<typeof budgetsView>;
  goals: Pick<ReturnType<typeof goalsView>, "items" | "totalReserved">;
  totals: { income: string; expense: string; result: string };
  /** The accounts in the period of comparison; null when it has no records. */
  totalsBefore: { income: string; expense: string } | null;
  review: readonly ReviewItem[];
}) {
  const { today, periods, accounts, cards, charges, entries, free } = sources;
  const { period, inProgress, month } = periods;
  const filtered = sources.accountIds.length > 0;
  const accountOf = (id: string | null) =>
    accounts.find((account) => account.id === id) ?? null;
  const cardOf = (id: string) => cards.find((card) => card.id === id) ?? null;

  // An account whose balance is not known on the last day stays out, as in what is free.
  const known = new Set(
    (balancesOn(sources.balances, [period.to]).get(period.to) ?? [])
      .filter((item) => item.presentation !== null)
      .map((item) => item.accountId),
  );
  const daily =
    inProgress && free
      ? free.accountIds
      : accounts
          .filter(
            (item) =>
              !item.archived &&
              dailyAccounts.has(item.type) &&
              known.has(item.id),
          )
          .map((item) => item.id);
  const past = balanceTrail(
    sources.balances,
    daily,
    { ...period, today },
    inProgress && free ? free.until : period.to,
  );
  const inDaily = new Set(daily);
  const income = entries
    .filter(
      (entry) =>
        entry.kind === "income" &&
        entry.status === "posted" &&
        entry.date >= period.from &&
        entry.date <= period.to &&
        inDaily.has(entry.accountId),
    )
    .flatMap((entry) => {
      const { value } = toPresentation(
        entry.amount,
        entry.currency,
        entry.date,
        sources.rates,
      );
      return value === null
        ? []
        : [{ date: entry.date, name: entry.description, value }];
    })
    .sort((a, b) => new Money(b.value).comparedTo(a.value))[0];

  const { items: cardPart, total: onCards } = purchasesBetween(
    filtered ? [] : charges,
    `${month}-01`,
    `${month}-31`,
  );
  const chosen = new Set(sources.accountIds);
  const accountPart = entries.flatMap((entry) => {
    if (
      entry.kind !== "expense" ||
      entry.cardPayment ||
      entry.status !== "posted" ||
      entry.date < period.from ||
      entry.date > period.to ||
      (filtered && !chosen.has(entry.accountId))
    )
      return [];
    return entryParts(entry).flatMap((part) => {
      const { value } = toPresentation(
        part.amount,
        entry.currency,
        entry.date,
        sources.rates,
      );
      return value === null
        ? []
        : [
            {
              categoryId: part.categoryId,
              name: entry.payee || entry.description,
              amount: value,
            },
          ];
    });
  });
  const groupOf = categoryGroups(sources.labels);
  const names = new Map<string, string>();
  const nameKey = (name: string) => {
    const key = normalized(name);
    if (!names.has(key)) names.set(key, name.trim());
    return key;
  };
  const { spent, left } = withCardSpending(sources.totals, onCards);
  // The same accounts and cards, in the period that the income is compared with.
  const cardsBefore = purchasesBetween(
    filtered ? [] : charges,
    periods.reference.from,
    periods.reference.to,
  );
  const spentBefore =
    sources.totalsBefore || cardsBefore.items.length
      ? withCardSpending(
          sources.totalsBefore ?? { income: "0.00", expense: "0.00" },
          cardsBefore.total,
        ).spent
      : undefined;
  const flow = shareOfLargest([
    { amount: sources.totals.income },
    { amount: spent },
  ]);

  // The sharpest hint of the queue: the account that is furthest from what its bank shows.
  const difference = sources.review
    .flatMap(({ type, detail }) =>
      type === "balance-difference" &&
      typeof detail.difference === "string" &&
      typeof detail.accountId === "string"
        ? [{ accountId: detail.accountId, difference: detail.difference }]
        : [],
    )
    .sort((a, b) =>
      new Money(b.difference).abs().comparedTo(new Money(a.difference).abs()),
    )[0];
  const differs = accountOf(difference?.accountId ?? null);

  return {
    free:
      inProgress && free ? { ...free, lines: freeLines(free, cards) } : null,
    trail:
      inProgress && free
        ? freeTrail(past, free, { from: period.from, today, cards })
        : past,
    closing: past.at(-1) ?? null,
    income: income ? { date: income.date, name: income.name } : null,
    next: [
      ...sources.overdue.map((invoice) => ({
        type: "invoice-due" as AgendaItem["type"],
        refId: invoice.cardId,
        date: invoice.due,
        planned: invoice.due,
        name: cardOf(invoice.cardId)?.nickname ?? "",
        account: null as string | null,
        institutionId: cardOf(invoice.cardId)?.institutionId ?? null,
        amount: invoice.amount as string | null,
        kind: "expense" as AgendaItem["kind"],
        status: "overdue",
      })),
      ...sources.agenda
        .filter((item) => item.type !== "invoice-closing")
        .filter(
          (item) => item.type !== "occurrence" || item.status === "expected",
        )
        .map((item) => ({
          type: item.type,
          refId: item.refId,
          date: item.effectiveDate,
          planned: item.date,
          name: item.title,
          account:
            accountOf(item.occurrence?.accountId ?? null)?.nickname ?? null,
          institutionId:
            item.type === "invoice-due"
              ? (cardOf(item.refId)?.institutionId ?? null)
              : null,
          amount: item.amount,
          kind: item.kind,
          status: item.status,
        })),
    ].slice(0, shown),
    month: {
      income: sources.totals.income,
      spent,
      accounts: sources.totals.expense,
      cards: onCards,
      left,
      spentChange: change(spent, spentBefore),
      result: sources.totals.result,
      shares: {
        income: flow(sources.totals.income),
        spent: flow(spent),
        accounts: flow(sources.totals.expense),
        cards: flow(onCards),
      },
    },
    categories: spentBy(
      accountPart.map(({ categoryId, amount }) => ({
        key: groupOf(categoryId),
        amount,
      })),
      cardPart.map(({ categoryId, amount }) => ({
        key: groupOf(categoryId),
        amount,
      })),
    )
      .slice(0, shown)
      .map((item) => {
        const label = sources.labels.find(({ id }) => id === item.key);
        return {
          ...item,
          name: label?.name ?? null,
          icon: label?.icon ?? null,
        };
      }),
    payees: spentBy(
      accountPart.map(({ name, amount }) => ({ key: nameKey(name), amount })),
      cardPart.map(({ merchant, description, amount }) => ({
        key: nameKey(merchant || description),
        amount,
      })),
    )
      .slice(0, shown)
      .map((item) => ({ ...item, name: names.get(item.key ?? "") ?? "" })),
    /** All goals in one line, for a phone. */
    goals: {
      reserved: sources.goals.totalReserved,
      count: sources.goals.items.length,
    },
    /** Category limits that ask for a look, beside the overall one. */
    limits: byAttention(sources.budgets)
      .filter(
        ({ budget, result }) =>
          budget.categoryId !== null && result.state !== "ok",
      )
      .slice(0, attention)
      .map(({ budget, result }) => ({
        id: budget.id,
        name: budget.name,
        state: result.state,
        available: result.available,
        exceeded: result.exceeded,
        shares: budgetShares(result),
      })),
    review: {
      total: sources.review.length,
      difference:
        difference && differs
          ? {
              name: differs.nickname,
              institutionId: differs.institutionId,
              amount: new Money(difference.difference).abs().toFixed(2),
              below: new Money(difference.difference).gt(0),
            }
          : null,
    },
  };
}
export type HomeView = ReturnType<typeof homeView>;

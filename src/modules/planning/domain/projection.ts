import type Decimal from "decimal.js";
import { Money } from "@/modules/transactions/domain/ledger";
import { splitInstallments, addMonths } from "@/modules/cards/domain/card";
import { addDays, daysBetween } from "./calendar";
import type { Occurrence } from "./recurrence";

export interface ProjectionAccount {
  id: string;
  name: string;
  /** Calculated balance (D-28). null means there is no reference: unknown, not zero. */
  balance: string | null;
}
export interface DueInvoice {
  cardId: string;
  cycle: string;
  due: string;
  outstanding: string;
  /** Account that pays it; invoices without one only affect the consolidated figure. */
  accountId: string | null;
}
export interface PendingMovement {
  accountId: string;
  date: string;
  /** Signed: income positive, expense negative. */
  amount: string;
  /** How the person knows it, for a screen that lists what is due. */
  name?: string;
  /** An income already recorded for a day ahead: as certain as an expected one. */
  income?: boolean;
  /** The other account of an own transfer: between accounts of one sum, nothing leaves it. */
  counterpartId?: string | null;
}
export interface Reservation {
  accountId: string | null;
  amount: string;
}
export interface ProjectionInput {
  today: string;
  until: string;
  accounts: ProjectionAccount[];
  occurrences: Occurrence[];
  invoices: DueInvoice[];
  pending: PendingMovement[];
  reservations: Reservation[];
  deductReservations: boolean;
}
export interface AccountProjection {
  accountId: string | null;
  name: string | null;
  balance: string | null;
  incomes: string;
  expenses: string;
  invoices: string;
  pending: string;
  reserved: string;
  projected: string | null;
  deficit: boolean;
}
export interface Projection {
  until: string;
  accounts: AccountProjection[];
  consolidated: AccountProjection;
  /** Why the figure is limited, in codes the interface can explain. */
  limitations: ("noReference" | "noAccounts" | "unassignedInvoices")[];
}
const sum = (values: Decimal[]) =>
  values.reduce((s, v) => s.plus(v), new Money(0));
/**
 * Spendable money until a date: reference balance, expected income, expected expenses, invoices due
 * and pending movements, optionally net of reservations. Credit limits and overdrafts are never
 * counted. A card is considered through its invoices only, so purchases and invoice are not both
 * subtracted.
 */
export function projectCash(input: ProjectionInput): Projection {
  const inWindow = (date: string) => date >= input.today && date <= input.until;
  const expected = input.occurrences.filter(
    (o) => o.status === "expected" && inWindow(o.effectiveDate),
  );
  const build = (
    accountId: string | null,
    name: string | null,
    balance: string | null,
    scoped: boolean,
  ): AccountProjection => {
    const mine = <T extends { accountId: string | null }>(items: T[]) =>
      scoped ? items.filter((i) => i.accountId === accountId) : items;
    const incomes = sum(
      mine(expected.filter((o) => o.kind === "income")).map(
        (o) => new Money(o.amount),
      ),
    );
    const expenses = sum(
      mine(expected.filter((o) => o.kind === "expense")).map(
        (o) => new Money(o.amount),
      ),
    );
    const invoices = sum(
      mine(input.invoices.filter((i) => inWindow(i.due))).map((i) =>
        new Money(i.outstanding).gt(0)
          ? new Money(i.outstanding)
          : new Money(0),
      ),
    );
    const pending = sum(
      mine(input.pending.filter((p) => p.date <= input.until)).map(
        (p) => new Money(p.amount),
      ),
    );
    const reserved = input.deductReservations
      ? sum(mine(input.reservations).map((r) => new Money(r.amount)))
      : new Money(0);
    const projected =
      balance === null
        ? null
        : new Money(balance)
            .plus(incomes)
            .minus(expenses)
            .minus(invoices)
            .plus(pending)
            .minus(reserved);
    return {
      accountId,
      name,
      balance,
      incomes: incomes.toFixed(2),
      expenses: expenses.toFixed(2),
      invoices: invoices.toFixed(2),
      pending: pending.toFixed(2),
      reserved: reserved.toFixed(2),
      projected: projected?.toFixed(2) ?? null,
      deficit: projected !== null && projected.lt(0),
    };
  };
  const accounts = input.accounts.map((a) =>
    build(a.id, a.name, a.balance, true),
  );
  const known = input.accounts.filter((a) => a.balance !== null);
  const consolidated = build(
    null,
    null,
    known.length === input.accounts.length && known.length > 0
      ? sum(known.map((a) => new Money(a.balance!))).toFixed(2)
      : null,
    false,
  );
  const limitations: Projection["limitations"] = [];
  if (input.accounts.length === 0) limitations.push("noAccounts");
  else if (known.length < input.accounts.length)
    limitations.push("noReference");
  if (input.invoices.some((i) => i.accountId === null && inWindow(i.due)))
    limitations.push("unassignedInvoices");
  return { until: input.until, accounts, consolidated, limitations };
}

/** One thing that enters or leaves the accounts until a date. */
export interface ProjectionMovement {
  kind: "income" | "bill" | "invoice" | "pending";
  /** Recurrence, card or account behind it. */
  refId: string;
  /** Null for an invoice: the card names it. */
  name: string | null;
  accountId: string | null;
  date: string;
  /** Signed. */
  amount: string;
}
/** The movements that `projectCash` adds up, one by one: together they are its four totals. */
export function projectionMovements(
  input: Pick<
    ProjectionInput,
    "today" | "until" | "occurrences" | "invoices" | "pending"
  >,
): ProjectionMovement[] {
  const inWindow = (date: string) => date >= input.today && date <= input.until;
  return [
    ...input.occurrences
      .filter((o) => o.status === "expected" && inWindow(o.effectiveDate))
      .map((o) => ({
        kind: o.kind === "income" ? ("income" as const) : ("bill" as const),
        refId: o.recurrenceId,
        name: o.name,
        accountId: o.accountId,
        date: o.effectiveDate,
        amount: new Money(
          o.kind === "income" ? o.amount : `-${o.amount}`,
        ).toFixed(2),
      })),
    ...input.invoices
      .filter((i) => inWindow(i.due) && new Money(i.outstanding).gt(0))
      .map((i) => ({
        kind: "invoice" as const,
        refId: i.cardId,
        name: null,
        accountId: i.accountId,
        date: i.due,
        amount: new Money(i.outstanding).negated().toFixed(2),
      })),
    ...input.pending
      .filter((p) => p.date <= input.until)
      .map((p) => ({
        kind: "pending" as const,
        refId: p.accountId,
        name: p.name ?? null,
        accountId: p.accountId,
        date: p.date,
        amount: new Money(p.amount).toFixed(2),
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Incomes recorded for a day ahead, in the shape of the ones that a series expects. */
export const recordedIncomes = (pending: readonly PendingMovement[]) =>
  pending
    .filter((p) => p.income)
    .map((p) => ({
      kind: "income" as const,
      status: "expected" as const,
      name: p.name ?? "",
      effectiveDate: p.date,
      amount: p.amount,
    }));

/** One thing that leaves the accounts before the next income. */
export interface FreeDue {
  kind: "invoice" | "bill" | "pending";
  /** Card, recurrence or account behind it. */
  refId: string;
  /** Null for an invoice: the card names it. */
  name: string | null;
  date: string;
  amount: string;
}
export interface FreeToSpend {
  /** Last day covered: the eve of the next income, or the end of the window without one. */
  until: string;
  nextIncome: { name: string; date: string; amount: string } | null;
  balance: string;
  reserved: string;
  bills: string;
  invoices: string;
  /** balance - reserved - bills - invoices, before any future income. */
  amount: string;
  /** Rounded down, so following it never spends more than there is. */
  perDay: string | null;
  days: number;
  negative: boolean;
  /** Every part of bills and invoices, by date; together they add up to both. */
  dues: FreeDue[];
  /** Accounts whose balance is counted. */
  accountIds: string[];
}
/**
 * What is left to spend before the next income, with every part shown. No expected income enters,
 * and an unpaid invoice counts even after its due date.
 */
export function freeToSpend(
  input: Pick<
    ProjectionInput,
    | "today"
    | "accounts"
    | "occurrences"
    | "invoices"
    | "pending"
    | "reservations"
  > & { withoutIncome: string },
): FreeToSpend | null {
  const { today } = input;
  const accounts = input.accounts.filter((a) => a.balance !== null);
  if (!accounts.length) return null;
  const ids = new Set(accounts.map((a) => a.id));
  const next = [
    ...input.occurrences,
    ...recordedIncomes(input.pending.filter((p) => ids.has(p.accountId))),
  ]
    .filter(
      (o) =>
        o.kind === "income" &&
        o.status === "expected" &&
        o.effectiveDate > today &&
        o.effectiveDate <= addDays(input.withoutIncome, 1),
    )
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))[0];
  const until = next ? addDays(next.effectiveDate, -1) : input.withoutIncome;
  const expenses = input.occurrences.filter((o) => o.kind === "expense");
  // An unpaid invoice counts today even after its due date.
  const invoices = input.invoices.map((i) => ({
    ...i,
    due: i.due < today ? today : i.due,
  }));
  const pending = input.pending.filter(
    (p) =>
      ids.has(p.accountId) &&
      new Money(p.amount).lt(0) &&
      !(p.counterpartId && ids.has(p.counterpartId)),
  );
  const dues: FreeDue[] = [
    ...invoices
      .filter((i) => i.due <= until && new Money(i.outstanding).gt(0))
      .map((i) => ({
        kind: "invoice" as const,
        refId: i.cardId,
        name: null,
        date: i.due,
        amount: new Money(i.outstanding).toFixed(2),
      })),
    ...expenses
      .filter(
        (o) =>
          o.status === "expected" &&
          o.effectiveDate >= today &&
          o.effectiveDate <= until,
      )
      .map((o) => ({
        kind: "bill" as const,
        refId: o.recurrenceId,
        name: o.name,
        date: o.effectiveDate,
        amount: new Money(o.amount).toFixed(2),
      })),
    ...pending
      .filter((p) => p.date <= until)
      .map((p) => ({
        kind: "pending" as const,
        refId: p.accountId,
        name: p.name ?? null,
        date: p.date < today ? today : p.date,
        amount: new Money(p.amount).negated().toFixed(2),
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const { consolidated } = projectCash({
    today,
    until,
    accounts,
    occurrences: expenses,
    invoices,
    pending,
    // A reserve kept in an account left out of this sum is already out of it.
    reservations: input.reservations.filter(
      (r) => r.accountId === null || ids.has(r.accountId),
    ),
    deductReservations: true,
  });
  const amount = new Money(consolidated.projected!);
  const days = daysBetween(today, until) + 1;
  return {
    until,
    nextIncome: next
      ? { name: next.name, date: next.effectiveDate, amount: next.amount }
      : null,
    balance: consolidated.balance!,
    reserved: consolidated.reserved,
    bills: new Money(consolidated.expenses)
      .minus(consolidated.pending)
      .toFixed(2),
    invoices: consolidated.invoices,
    amount: amount.toFixed(2),
    perDay: amount.gt(0)
      ? amount.div(days).toDecimalPlaces(2, Money.ROUND_DOWN).toFixed(2)
      : null,
    days,
    negative: amount.lt(0),
    dues,
    accountIds: accounts.map((a) => a.id),
  };
}

export type Adjustment =
  | {
      type: "purchase";
      name: string;
      amount: string;
      installments: number;
      startMonth: string;
    }
  | {
      type: "recurring-expense";
      name: string;
      amount: string;
      startMonth: string;
      endMonth: string | null;
    }
  | {
      type: "income-change";
      name: string;
      /** Signed monthly change. */
      amount: string;
      startMonth: string;
      endMonth: string | null;
    }
  | {
      type: "category-cut";
      name: string;
      categoryId: string;
      percent: number;
      startMonth: string;
      endMonth: string | null;
    };
export interface SeriesInput {
  startBalance: string | null;
  months: string[];
  occurrences: Occurrence[];
  /** Month → invoices that fall due in it (cash timing). */
  invoicesByMonth: Record<string, string>;
  adjustments: Adjustment[];
  /** Income and expenses already recorded for days ahead. */
  recorded?: readonly { date: string; amount: string }[];
}
export interface SeriesPoint {
  month: string;
  income: string;
  expenses: string;
  cards: string;
  adjustments: string;
  net: string;
  balance: string | null;
}
const within = (month: string, start: string, end: string | null) =>
  month >= start && (end === null || month <= end);
/**
 * Monthly cash series from known recurrences and invoices. A scenario only changes this series;
 * it never creates a movement. Months of the window start from the reference balance when known.
 */
export function cashSeries(input: SeriesInput): SeriesPoint[] {
  let balance =
    input.startBalance === null ? null : new Money(input.startBalance);
  const purchases = input.adjustments.flatMap((a) =>
    a.type === "purchase"
      ? splitInstallments(a.amount, a.installments).map((amount, index) => ({
          month: addMonths(a.startMonth, index),
          amount,
        }))
      : [],
  );
  return input.months.map((month) => {
    const here = input.occurrences.filter(
      (o) => o.status === "expected" && o.date.startsWith(month),
    );
    const recorded = (input.recorded ?? [])
      .filter((item) => item.date.startsWith(month))
      .map((item) => new Money(item.amount));
    let income = sum([
      ...here
        .filter((o) => o.kind === "income")
        .map((o) => new Money(o.amount)),
      ...recorded.filter((amount) => amount.gt(0)),
    ]);
    const expenses = sum([
      ...here
        .filter((o) => o.kind === "expense")
        .map((o) => new Money(o.amount)),
      ...recorded
        .filter((amount) => amount.lt(0))
        .map((amount) => amount.negated()),
    ]);
    let delta = new Money(0);
    for (const a of input.adjustments) {
      if (a.type === "income-change" && within(month, a.startMonth, a.endMonth))
        income = income.plus(a.amount);
      if (
        a.type === "recurring-expense" &&
        within(month, a.startMonth, a.endMonth)
      )
        delta = delta.minus(a.amount);
      if (
        a.type === "category-cut" &&
        within(month, a.startMonth, a.endMonth)
      ) {
        const cut = sum(
          here
            .filter(
              (o) => o.kind === "expense" && o.categoryId === a.categoryId,
            )
            .map((o) => new Money(o.amount)),
        )
          .times(a.percent)
          .div(100);
        delta = delta.plus(cut);
      }
    }
    for (const p of purchases)
      if (p.month === month) delta = delta.minus(p.amount);
    const cards = new Money(input.invoicesByMonth[month] ?? "0");
    const net = income.minus(expenses).minus(cards).plus(delta);
    balance = balance === null ? null : balance.plus(net);
    return {
      month,
      income: income.toFixed(2),
      expenses: expenses.toFixed(2),
      cards: cards.toFixed(2),
      adjustments: delta.toFixed(2),
      net: net.toFixed(2),
      balance: balance?.toFixed(2) ?? null,
    };
  });
}
export function compareSeries(
  baseline: SeriesPoint[],
  scenario: SeriesPoint[],
) {
  const last = (series: SeriesPoint[]) => series.at(-1)?.balance ?? null;
  const lowest = (series: SeriesPoint[]) => {
    const known = series.filter((p) => p.balance !== null);
    return known.length
      ? known.reduce((a, b) => (new Money(a.balance!).lte(b.balance!) ? a : b))
      : null;
  };
  const deficits = (series: SeriesPoint[]) =>
    series
      .filter((p) => p.balance !== null && new Money(p.balance).lt(0))
      .map((p) => p.month);
  const baseEnd = last(baseline);
  const scenarioEnd = last(scenario);
  return {
    endBalanceDifference:
      baseEnd !== null && scenarioEnd !== null
        ? new Money(scenarioEnd).minus(baseEnd).toFixed(2)
        : null,
    totalNetDifference: sum(scenario.map((p) => new Money(p.net)))
      .minus(sum(baseline.map((p) => new Money(p.net))))
      .toFixed(2),
    baselineLowest: lowest(baseline),
    scenarioLowest: lowest(scenario),
    baselineDeficits: deficits(baseline),
    scenarioDeficits: deficits(scenario),
  };
}

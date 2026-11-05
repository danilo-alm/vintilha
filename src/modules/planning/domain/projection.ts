import type Decimal from "decimal.js";
import { Money } from "@/modules/transactions/domain/ledger";
import { splitInstallments, addMonths } from "@/modules/cards/domain/card";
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
    let income = sum(
      here.filter((o) => o.kind === "income").map((o) => new Money(o.amount)),
    );
    const expenses = sum(
      here.filter((o) => o.kind === "expense").map((o) => new Money(o.amount)),
    );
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

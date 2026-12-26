import { addDays, daysBetween } from "@/modules/planning/domain/calendar";
import type { FreeToSpend } from "@/modules/planning/domain/projection";
import { Money } from "@/modules/transactions/domain/ledger";
import { balancesOn, type BalanceSources } from "./balances";

export interface TrailStep {
  date: string;
  /** Place in the period, from 0 to 1. */
  at: number;
  /** Exact balance at the end of that day. */
  value: string;
  kind: "past" | "today" | "expected" | "end";
}

/** Every day of a period, both ends included. */
const daysOf = (from: string, to: string) =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, index) =>
    addDays(from, index),
  );

/**
 * Balance of some accounts at the end of each day, added in the presentation currency. A day on
 * which one of them still has no balance is left out: a missing part is not zero. Days that change
 * nothing are left out too, except the ends.
 */
export function balanceTrail(
  sources: BalanceSources,
  accountIds: readonly string[],
  period: { from: string; to: string; today: string },
  end = period.to,
): TrailStep[] {
  const last = period.to < period.today ? period.to : period.today;
  if (last < period.from || !accountIds.length) return [];
  const ids = new Set(accountIds);
  const accounts = sources.accounts.filter(({ id }) => ids.has(id));
  const entries = sources.entries;
  const length = Math.max(1, daysBetween(period.from, end));
  const known = [
    ...balancesOn({ ...sources, accounts, entries }, daysOf(period.from, last)),
  ].flatMap(([date, balances]) =>
    balances.length && balances.every((item) => item.presentation !== null)
      ? [
          {
            date,
            at: daysBetween(period.from, date) / length,
            value: balances
              .reduce((sum, item) => sum.plus(item.presentation!), new Money(0))
              .toFixed(2),
          },
        ]
      : [],
  );
  return known.flatMap((point, index) => {
    const ends = index === 0 || index === known.length - 1;
    return ends || known[index - 1]!.value !== point.value
      ? [
          {
            ...point,
            kind:
              point.date === period.today
                ? ("today" as const)
                : ("past" as const),
          },
        ]
      : [];
  });
}

/**
 * The trail of what is free: the balance of the days that passed, then what is due until the next
 * income, each on its date, and last what goals keep. It ends exactly at what is free.
 */
export function freeTrail(
  past: readonly TrailStep[],
  free: Pick<FreeToSpend, "until" | "balance" | "dues" | "reserved" | "amount">,
  { from, today }: { from: string; today: string },
): TrailStep[] {
  const length = Math.max(1, daysBetween(from, free.until));
  const at = (date: string) => daysBetween(from, date) / length;
  const steps: TrailStep[] = [
    ...past.filter((step) => step.date < today),
    { date: today, at: at(today), value: free.balance, kind: "today" },
  ];
  let value = new Money(free.balance);
  let place = at(today);
  for (const date of new Set(free.dues.map((due) => due.date))) {
    value = free.dues
      .filter((due) => due.date === date)
      .reduce((rest, due) => rest.minus(due.amount), value);
    // What is already late is drawn on today: the money has not left yet.
    place = Math.max(at(date), at(today));
    steps.push({
      date,
      at: place,
      value: value.toFixed(2),
      kind: "expected",
    });
  }
  // What goals keep has no date: it is drawn between the last due date and the end.
  if (!new Money(free.reserved).isZero())
    steps.push({
      date: free.until,
      at: (place + 1) / 2,
      value: free.amount,
      kind: "expected",
    });
  steps.push({ date: free.until, at: 1, value: free.amount, kind: "end" });
  return steps;
}

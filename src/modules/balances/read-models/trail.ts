import { addDays, daysBetween } from "@/modules/planning/domain/calendar";
import type { FreeToSpend } from "@/modules/planning/domain/projection";
import { toPresentation } from "@/modules/currencies/domain/fx";
import { legs, Money } from "@/modules/transactions/domain/ledger";
import { balancesOn, type BalanceSources } from "./balances";

/** One thing that moves the balance on a day. */
export interface TrailEvent {
  kind: "invoice" | "bill" | "income" | "pending" | "movement" | "reserved";
  /** Null for an invoice, which its bank names, and for what has no name. */
  name: string | null;
  institutionId: string | null;
  /** Signed, in the currency of the trail. */
  amount: string;
}

export interface TrailStep {
  date: string;
  /** Place in the period, from 0 to 1. */
  at: number;
  /** Exact balance at the end of that day. */
  value: string;
  kind: "past" | "today" | "expected" | "end";
  /** What changed the balance on that day, the largest first. */
  events: readonly TrailEvent[];
}

/** The largest first, whichever way the money goes. */
export const bySize = (a: TrailEvent, b: TrailEvent) =>
  new Money(b.amount).abs().comparedTo(new Money(a.amount).abs());

/** What moved some accounts, by day. An own transfer inside the sum moves nothing. */
function movementsByDay({ accounts, entries, rates }: BalanceSources) {
  const currencies = new Map(accounts.map((item) => [item.id, item.currency]));
  const days = new Map<string, TrailEvent[]>();
  for (const entry of entries) {
    if (entry.status !== "posted") continue;
    const own = legs(entry).filter((leg) => currencies.has(leg.accountId));
    if (own.length === 2 && own[0]!.date === own[1]!.date) continue;
    for (const leg of own) {
      const { value } = toPresentation(
        leg.amount,
        currencies.get(leg.accountId)!,
        leg.date,
        rates,
      );
      if (value === null) continue;
      const list = days.get(leg.date) ?? [];
      list.push({
        kind: "movement",
        name: entry.description || entry.payee || null,
        institutionId: null,
        amount: value,
      });
      days.set(leg.date, list);
    }
  }
  for (const list of days.values()) list.sort(bySize);
  return days;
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
  const moved = movementsByDay({ ...sources, accounts });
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
            events: moved.get(point.date) ?? [],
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
  {
    from,
    today,
    cards = [],
  }: {
    from: string;
    today: string;
    cards?: readonly { id: string; institutionId: string | null }[];
  },
): TrailStep[] {
  const length = Math.max(1, daysBetween(from, free.until));
  const at = (date: string) => daysBetween(from, date) / length;
  const steps: TrailStep[] = [
    ...past.filter((step) => step.date < today),
    {
      date: today,
      at: at(today),
      value: free.balance,
      kind: "today",
      events: past.find((step) => step.date === today)?.events ?? [],
    },
  ];
  let value = new Money(free.balance);
  let place = at(today);
  for (const date of new Set(free.dues.map((due) => due.date))) {
    const dues = free.dues.filter((due) => due.date === date);
    value = dues.reduce((rest, due) => rest.minus(due.amount), value);
    // What is already late is drawn on today: the money has not left yet.
    place = Math.max(at(date), at(today));
    steps.push({
      date,
      at: place,
      value: value.toFixed(2),
      kind: "expected",
      events: dues
        .map((due) => ({
          kind: due.kind,
          name: due.name || null,
          institutionId:
            due.kind === "invoice"
              ? (cards.find(({ id }) => id === due.refId)?.institutionId ??
                null)
              : null,
          amount: new Money(due.amount).negated().toFixed(2),
        }))
        .sort(bySize),
    });
  }
  // What goals keep has no date: it is drawn between the last due date and the end.
  if (!new Money(free.reserved).isZero())
    steps.push({
      date: free.until,
      at: (place + 1) / 2,
      value: free.amount,
      kind: "expected",
      events: [
        {
          kind: "reserved",
          name: null,
          institutionId: null,
          amount: new Money(free.reserved).negated().toFixed(2),
        },
      ],
    });
  steps.push({
    date: free.until,
    at: 1,
    value: free.amount,
    kind: "end",
    events: [],
  });
  return steps;
}

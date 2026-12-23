import type Decimal from "decimal.js";
import { Money } from "@/modules/transactions/domain/ledger";
import { addMonthsClamped, daysBetween } from "./calendar";

export const goalKinds = ["goal", "provision", "emergency"] as const;
export type GoalKind = (typeof goalKinds)[number];
export interface GoalDetails {
  kind: GoalKind;
  name: string;
  /** Fixed target. Emergency reserves derive it from months of essential expenses. */
  target: string | null;
  deadline: string | null;
  priority: 1 | 2 | 3;
  /** Account whose money is reserved. The reserve stays in that account's balance. */
  accountId: string | null;
  /** Provision: category of the future expense that will release the reserve. */
  categoryId: string | null;
  emergencyMonths: number | null;
  essentialCategoryIds: string[];
  essentialMonthly: string | null;
}
export interface Contribution {
  id: string;
  date: string;
  /** Positive reserves money; negative takes it back. */
  amount: string;
  note: string;
}
export interface Goal extends GoalDetails {
  id: string;
  version: number;
  status: "active" | "completed" | "archived";
  contributions: Contribution[];
}
export function reserved(goal: Goal) {
  // A completed provision/goal releases its reserve: the final expense is counted once.
  return goal.status === "active"
    ? goal.contributions.reduce((sum, c) => sum.plus(c.amount), new Money(0))
    : new Money(0);
}
export function resolveTarget(goal: Goal, essentialBase: string | null) {
  if (goal.kind !== "emergency")
    return goal.target ? new Money(goal.target) : null;
  const base = goal.essentialMonthly ?? essentialBase;
  return base && goal.emergencyMonths
    ? new Money(base).times(goal.emergencyMonths)
    : null;
}
const ceilCents = (value: Decimal) =>
  value.times(100).ceil().div(100).toFixed(2);
export function monthsUntil(today: string, deadline: string) {
  const days = daysBetween(today, deadline);
  return days <= 0 ? 0 : Math.max(1, Math.ceil(days / 30.4375));
}
export interface GoalProgress {
  target: string | null;
  reserved: string;
  remaining: string | null;
  percent: number | null;
  /** Emergency reserve: what one month costs, where that came from and how many it already pays. */
  emergency: {
    monthlyBase: string;
    source: "informed" | "average";
    monthsCovered: string;
  } | null;
  monthsLeft: number | null;
  /** Suggested monthly contribution to reach the target by the deadline. */
  monthlyNeeded: string | null;
  overdue: boolean;
  /** Effect of moving the deadline: contribution needed later or sooner. */
  delayed: { months: number; monthlyNeeded: string } | null;
  anticipated: { months: number; monthlyNeeded: string } | null;
}
export function goalProgress(
  goal: Goal,
  today: string,
  essentialBase: string | null,
  shift = 3,
): GoalProgress {
  const target = resolveTarget(goal, essentialBase);
  const monthlyBase =
    goal.kind === "emergency" ? (goal.essentialMonthly ?? essentialBase) : null;
  const held = reserved(goal);
  const remaining = target ? Money.max(target.minus(held), 0) : null;
  const monthsLeft = goal.deadline ? monthsUntil(today, goal.deadline) : null;
  const needed = (months: number) =>
    remaining && months > 0 ? ceilCents(remaining.div(months)) : null;
  const moved = (delta: number) =>
    goal.deadline && monthsLeft !== null && monthsLeft + delta >= 1
      ? needed(monthsLeft + delta)
      : null;
  const delayed = moved(shift);
  const anticipated = moved(-shift);
  return {
    target: target?.toFixed(2) ?? null,
    reserved: held.toFixed(2),
    remaining: remaining?.toFixed(2) ?? null,
    percent:
      target && target.gt(0)
        ? Math.min(100, Math.floor(held.div(target).times(100).toNumber()))
        : null,
    emergency:
      monthlyBase && new Money(monthlyBase).gt(0)
        ? {
            monthlyBase: new Money(monthlyBase).toFixed(2),
            source: goal.essentialMonthly ? "informed" : "average",
            // Rounded down: a reserve never looks longer than it is.
            monthsCovered: Money.max(held, 0)
              .div(monthlyBase)
              .toDecimalPlaces(1, Money.ROUND_DOWN)
              .toString(),
          }
        : null,
    monthsLeft,
    monthlyNeeded: monthsLeft ? needed(monthsLeft) : null,
    overdue:
      goal.status === "active" &&
      !!goal.deadline &&
      goal.deadline < today &&
      !!remaining &&
      remaining.gt(0),
    delayed: delayed ? { months: shift, monthlyNeeded: delayed } : null,
    anticipated: anticipated
      ? { months: shift, monthlyNeeded: anticipated }
      : null,
  };
}
/** Several goals may point at the same account; the sum is checked against its balance. */
export function allocations(
  goals: Goal[],
  balances: Map<string, string | null>,
) {
  const byAccount = new Map<string, Decimal>();
  for (const goal of goals) {
    if (!goal.accountId) continue;
    byAccount.set(
      goal.accountId,
      (byAccount.get(goal.accountId) ?? new Money(0)).plus(reserved(goal)),
    );
  }
  return [...byAccount].map(([accountId, total]) => {
    const balance = balances.get(accountId) ?? null;
    return {
      accountId,
      reserved: total.toFixed(2),
      balance,
      /** Money in the account that no goal holds yet; never negative, null while unknown. */
      free:
        balance === null
          ? null
          : Money.max(new Money(balance).minus(total), 0).toFixed(2),
      // Without a balance reference there is nothing to compare against: unknown, not fine.
      status:
        balance === null
          ? ("unknown" as const)
          : total.gt(balance)
            ? ("over" as const)
            : ("ok" as const),
    };
  });
}
/** Average monthly spending of the essential categories in the last complete months. */
export function essentialMonthly(
  entries: {
    date: string;
    amount: string;
    kind: string;
    status: string;
    categoryId: string | null;
    cardPayment?: unknown;
  }[],
  categoryIds: Set<string>,
  today: string,
  months = 3,
) {
  if (categoryIds.size === 0) return null;
  const end = addMonthsClamped(`${today.slice(0, 7)}-01`, 0);
  const start = addMonthsClamped(end, -months);
  const total = entries
    .filter(
      (e) =>
        e.kind === "expense" &&
        e.status === "posted" &&
        !e.cardPayment &&
        e.categoryId &&
        categoryIds.has(e.categoryId) &&
        e.date >= start &&
        e.date < end,
    )
    .reduce((sum, e) => sum.plus(e.amount), new Money(0));
  return total.isZero() ? null : total.div(months).toFixed(2);
}

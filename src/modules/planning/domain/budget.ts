import { Money } from "@/modules/transactions/domain/ledger";
import { schedule, type Charge } from "@/modules/cards/domain/card";
import { addMonths } from "@/modules/cards/domain/card";
import type { Occurrence } from "./recurrence";

export interface BudgetDetails {
  name: string;
  /** null is the overall budget: every expense once, never the sum of its categories. */
  categoryId: string | null;
  limit: string;
  startMonth: string;
  carryOver: "carry" | "reset";
  /** How card spending enters: purchases on their date, or installments in their cycle. */
  cardBase: "consumption" | "commitments";
  alertPercent: number;
}
export interface Budget extends BudgetDetails {
  id: string;
  version: number;
  archived: boolean;
}
export interface BudgetEntry {
  date: string;
  amount: string;
  kind: string;
  status: "posted" | "pending";
  categoryId: string | null;
  cardPayment?: unknown;
}
export interface BudgetFacts {
  entries: BudgetEntry[];
  charges: Charge[];
  occurrences: Occurrence[];
  /** categoryId → parentId for the category tree. */
  parents: Map<string, string | null>;
  today: string;
}
export type BudgetState = "ok" | "alert" | "over";
export interface BudgetMonth {
  month: string;
  limit: string;
  carryIn: string;
  /** Posted spending (and card spending whose date has arrived). */
  realized: string;
  /** Pending entries, expected recurrences and card amounts still to come. */
  committed: string;
  available: string;
  /** Limit plus carry-over: what `available` is left of and `exceeded` is over. */
  cap: string;
  /** How far past the cap, without a sign; null within it. */
  exceeded: string | null;
  /** realized + committed: what the month tends to reach, from known data only. */
  projected: string;
  percent: number;
  state: BudgetState;
}

/** The category itself plus every descendant. */
export function subtree(
  categoryId: string,
  parents: Map<string, string | null>,
) {
  const result = new Set([categoryId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, parent] of parents)
      if (parent && result.has(parent) && !result.has(id)) {
        result.add(id);
        changed = true;
      }
  }
  return result;
}
function spend(
  budget: Pick<Budget, "categoryId" | "cardBase">,
  month: string,
  facts: BudgetFacts,
) {
  const scope = budget.categoryId
    ? subtree(budget.categoryId, facts.parents)
    : null;
  const inScope = (id: string | null) =>
    !scope || (id !== null && scope.has(id));
  let realized = new Money(0);
  let committed = new Money(0);
  for (const entry of facts.entries) {
    if (
      entry.kind !== "expense" ||
      entry.cardPayment ||
      !entry.date.startsWith(month) ||
      !inScope(entry.categoryId)
    )
      continue;
    if (entry.status === "posted") realized = realized.plus(entry.amount);
    else committed = committed.plus(entry.amount);
  }
  for (const occurrence of facts.occurrences)
    if (
      occurrence.kind === "expense" &&
      occurrence.status === "expected" &&
      occurrence.date.startsWith(month) &&
      inScope(occurrence.categoryId)
    )
      committed = committed.plus(occurrence.amount);
  const categoryOf = (charge: Charge) =>
    charge.kind === "refund"
      ? (facts.charges.find((c) => c.id === charge.refundOf)?.categoryId ??
        null)
      : charge.categoryId;
  for (const charge of facts.charges) {
    if (!inScope(categoryOf(charge))) continue;
    if (budget.cardBase === "consumption") {
      // Isolated installments have no known total, so they cannot enter this base.
      if (
        charge.kind !== "purchase" ||
        charge.installmentNumber !== null ||
        !charge.date.startsWith(month)
      )
        continue;
      const amount = new Money(charge.amount);
      if (charge.date <= facts.today) realized = realized.plus(amount);
      else committed = committed.plus(amount);
    } else
      for (const item of schedule(charge)) {
        if (item.cycle !== month) continue;
        if (item.cycle <= facts.today.slice(0, 7))
          realized = realized.plus(item.amount);
        else committed = committed.plus(item.amount);
      }
  }
  return { realized, committed };
}
/**
 * What already went out in the last complete months, in the scope a limit would have, oldest first,
 * and the average of them; null when nothing did.
 */
export function recentSpending(
  scope: Pick<Budget, "categoryId" | "cardBase">,
  facts: BudgetFacts,
  count = 3,
) {
  const current = facts.today.slice(0, 7);
  const months = Array.from({ length: count }, (_, index) => {
    const month = addMonths(current, index - count);
    return { month, amount: spend(scope, month, facts).realized.toFixed(2) };
  });
  const total = months.reduce(
    (sum, { amount }) => sum.plus(amount),
    new Money(0),
  );
  return {
    months,
    average: total.gt(0) ? total.div(count).toFixed(2) : null,
  };
}
export function budgetMonth(
  budget: Budget,
  month: string,
  facts: BudgetFacts,
): BudgetMonth {
  let carry = new Money(0);
  if (budget.carryOver === "carry") {
    let cursor = budget.startMonth;
    for (let step = 0; cursor < month && step < 120; step++) {
      const { realized } = spend(budget, cursor, facts);
      const left = new Money(budget.limit).plus(carry).minus(realized);
      carry = left.gt(0) ? left : new Money(0);
      cursor = addMonths(cursor, 1);
    }
  }
  const { realized, committed } = spend(budget, month, facts);
  const cap = new Money(budget.limit).plus(carry);
  const projected = realized.plus(committed);
  const percent = cap.gt(0)
    ? Math.round(projected.div(cap).times(100).toNumber())
    : projected.gt(0)
      ? 999
      : 0;
  return {
    month,
    limit: new Money(budget.limit).toFixed(2),
    carryIn: carry.toFixed(2),
    realized: realized.toFixed(2),
    committed: committed.toFixed(2),
    available: cap.minus(projected).toFixed(2),
    cap: cap.toFixed(2),
    exceeded: projected.gt(cap) ? projected.minus(cap).toFixed(2) : null,
    projected: projected.toFixed(2),
    percent,
    // Exact comparison: the rounded percent is only for display.
    state: projected.gt(cap)
      ? "over"
      : cap.gt(0) && projected.gte(cap.times(budget.alertPercent).div(100))
        ? "alert"
        : "ok",
  };
}

/**
 * Envelopes: the optional allocation method (RF-07). Money received in the month is distributed;
 * what remains to assign is explicit, and an envelope carries its unspent balance forward.
 */
export interface EnvelopeDetails {
  name: string;
  categoryIds: string[];
  /** month (YYYY-MM) → amount assigned that month. */
  allocations: Record<string, string>;
}
export interface Envelope extends EnvelopeDetails {
  id: string;
  version: number;
  archived: boolean;
}
export function envelopeMonth(
  envelope: Envelope,
  month: string,
  facts: Pick<BudgetFacts, "entries" | "parents">,
) {
  const categories = new Set(
    envelope.categoryIds.flatMap((id) => [...subtree(id, facts.parents)]),
  );
  const spentUntil = (predicate: (day: string) => boolean) =>
    facts.entries
      .filter(
        (entry) =>
          entry.kind === "expense" &&
          entry.status === "posted" &&
          !entry.cardPayment &&
          entry.categoryId !== null &&
          categories.has(entry.categoryId) &&
          predicate(entry.date),
      )
      .reduce((sum, entry) => sum.plus(entry.amount), new Money(0));
  const assignedUntil = (predicate: (key: string) => boolean) =>
    Object.entries(envelope.allocations)
      .filter(([key]) => predicate(key))
      .reduce((sum, [, value]) => sum.plus(value), new Money(0));
  const carry = assignedUntil((key) => key < month).minus(
    spentUntil((day) => day.slice(0, 7) < month),
  );
  const assigned = new Money(envelope.allocations[month] ?? "0");
  const spent = spentUntil((day) => day.startsWith(month));
  return {
    month,
    carry: carry.toFixed(2),
    assigned: assigned.toFixed(2),
    spent: spent.toFixed(2),
    available: carry.plus(assigned).minus(spent).toFixed(2),
  };
}
/** Income received until the month, minus everything assigned until then. Can be negative. */
export function toAssign(
  envelopes: readonly Envelope[],
  month: string,
  entries: readonly BudgetEntry[],
) {
  const income = entries
    .filter(
      (entry) =>
        entry.kind === "income" &&
        entry.status === "posted" &&
        entry.date.slice(0, 7) <= month,
    )
    .reduce((sum, entry) => sum.plus(entry.amount), new Money(0));
  const assigned = envelopes
    .flatMap((envelope) => Object.entries(envelope.allocations))
    .filter(([key]) => key <= month)
    .reduce((sum, [, value]) => sum.plus(value), new Money(0));
  return income.minus(assigned).toFixed(2);
}

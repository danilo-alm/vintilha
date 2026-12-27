import { subtree } from "@/modules/transactions/domain/categories";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  addMonths,
  schedule,
  type Charge,
  type ScheduledItem,
} from "@/modules/cards/domain/card";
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

/** A refund returns to the category of what it refunds. */
const chargeCategory = (charge: Charge, charges: readonly Charge[]) =>
  charge.kind === "refund"
    ? (charges.find((c) => c.id === charge.refundOf)?.categoryId ?? null)
    : charge.categoryId;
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
  for (const charge of facts.charges) {
    if (!inScope(chargeCategory(charge, facts.charges))) continue;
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
 * Envelopes: the optional allocation method (RF-07). The money there is gets distributed; what
 * remains to assign is explicit, and an envelope carries its unspent balance forward.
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
export type EnvelopeFacts = Pick<
  BudgetFacts,
  "entries" | "charges" | "parents" | "today"
>;

/**
 * Month in which a card item leaves its envelope: the one of the purchase, and one more for each
 * later installment, never after the invoice that brings it. An isolated later installment and a
 * financed balance have no such day and follow their invoice.
 */
function cardMonth(item: ScheduledItem) {
  if (!item.date || (!item.planned && item.number > 1)) return item.cycle;
  const month = addMonths(item.date.slice(0, 7), item.number - 1);
  return month < item.cycle ? month : item.cycle;
}
/** Whether a card item has already left its envelope. */
const cardCounted = (item: ScheduledItem, today: string) =>
  (!item.date || item.date <= today) && cardMonth(item) <= today.slice(0, 7);

/**
 * What left the envelope by month, up to today: account expenses and card purchases, never the
 * payment of an invoice. What was spent before the envelope first received money is not its own.
 */
function envelopeSpending(envelope: Envelope, facts: EnvelopeFacts) {
  const categories = new Set(
    envelope.categoryIds.flatMap((id) => [...subtree(id, facts.parents)]),
  );
  const mine = (id: string | null) => id !== null && categories.has(id);
  return [
    ...facts.entries
      .filter(
        (entry) =>
          entry.kind === "expense" &&
          entry.status === "posted" &&
          !entry.cardPayment &&
          entry.date <= facts.today &&
          mine(entry.categoryId),
      )
      .map(({ date, amount }) => ({ month: date.slice(0, 7), amount })),
    ...facts.charges
      .filter((charge) => mine(chargeCategory(charge, facts.charges)))
      .flatMap(schedule)
      .filter((item) => cardCounted(item, facts.today))
      .map((item) => ({ month: cardMonth(item), amount: item.amount })),
  ];
}
const firstAssigned = (envelope: Envelope) =>
  Object.entries(envelope.allocations)
    .filter(([, value]) => !new Money(value).isZero())
    .map(([key]) => key)
    .sort()[0];
const total = (items: readonly { amount: string }[]) =>
  items.reduce((sum, { amount }) => sum.plus(amount), new Money(0));
const assignedIn = (envelope: Envelope, predicate: (key: string) => boolean) =>
  total(
    Object.entries(envelope.allocations)
      .filter(([key]) => predicate(key))
      .map(([, amount]) => ({ amount })),
  );

export function envelopeMonth(
  envelope: Envelope,
  month: string,
  facts: EnvelopeFacts,
) {
  const spending = envelopeSpending(envelope, facts);
  const start = firstAssigned(envelope) ?? month;
  const carry = assignedIn(envelope, (key) => key < month).minus(
    total(spending.filter((s) => s.month >= start && s.month < month)),
  );
  const assigned = new Money(envelope.allocations[month] ?? "0");
  const spent = total(spending.filter((s) => s.month === month));
  return {
    month,
    carry: carry.toFixed(2),
    assigned: assigned.toFixed(2),
    spent: spent.toFixed(2),
    available: carry.plus(assigned).minus(spent).toFixed(2),
  };
}

/** What an envelope still holds today, with later months already assigned; never negative. */
function envelopeHeld(envelope: Envelope, facts: EnvelopeFacts) {
  const start = firstAssigned(envelope);
  if (!start) return new Money(0);
  const left = assignedIn(envelope, () => true).minus(
    total(envelopeSpending(envelope, facts).filter((s) => s.month >= start)),
  );
  return Money.max(left, 0);
}

export interface UnassignedMoney {
  balance: string;
  reserved: string;
  invoices: string;
  envelopes: string;
  /** balance - reserved - invoices - envelopes. Can be negative. */
  amount: string;
}
/**
 * Money there is today without a destination, with every part shown. It is always today's money,
 * whatever the month on screen. A card purchase leaves its envelope and enters the invoice owed at
 * the same time, so neither buying nor paying the invoice changes this figure. Null while no
 * balance is known.
 */
export function unassignedMoney({
  accounts,
  reservations,
  invoices,
  envelopes,
  facts,
}: {
  accounts: readonly { id: string; balance: string | null }[];
  reservations: readonly { accountId: string | null; amount: string }[];
  invoices: readonly { items: ScheduledItem[]; outstanding: string }[];
  envelopes: readonly Envelope[];
  facts: EnvelopeFacts;
}): UnassignedMoney | null {
  const known = accounts.flatMap(({ id, balance }) =>
    balance === null ? [] : [{ id, amount: balance }],
  );
  if (!known.length) return null;
  const ids = new Set(known.map(({ id }) => id));
  const balance = total(known);
  // A reserve kept in an account left out of this sum is already out of it.
  const reserved = total(
    reservations.filter((r) => r.accountId === null || ids.has(r.accountId)),
  );
  // Installments of later months are not owed yet here, as they have not left the envelope either.
  const owed = invoices.reduce(
    (sum, invoice) =>
      sum.plus(
        Money.max(
          new Money(invoice.outstanding).minus(
            total(
              invoice.items.filter((item) => !cardCounted(item, facts.today)),
            ),
          ),
          0,
        ),
      ),
    new Money(0),
  );
  const held = envelopes.reduce(
    (sum, envelope) => sum.plus(envelopeHeld(envelope, facts)),
    new Money(0),
  );
  return {
    balance: balance.toFixed(2),
    reserved: reserved.toFixed(2),
    invoices: owed.toFixed(2),
    envelopes: held.toFixed(2),
    amount: balance.minus(reserved).minus(owed).minus(held).toFixed(2),
  };
}

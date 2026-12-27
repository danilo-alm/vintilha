import { Money } from "@/modules/transactions/domain/ledger";

export const cardBrands = [
  "visa",
  "mastercard",
  "elo",
  "amex",
  "hipercard",
  "other",
] as const;
export const chargeKinds = [
  "purchase",
  "fee",
  "annual-fee",
  "interest",
  "iof",
  "refund",
] as const;
export type ChargeKind = (typeof chargeKinds)[number];
export interface CardDetails {
  nickname: string;
  institutionId: string | null;
  /** Masked identifier: the last four digits only, never the full number. */
  last4: string | null;
  product: string;
  /** Informed by the issuer (1–31). Short months use their last day. */
  closingDay: number;
  dueDay: number;
  /** Informed limit. Availability derived from it is a local estimate. */
  creditLimit: string | null;
  payAccountId: string | null;
  currency: "BRL";
  /** Network printed on the card. Text only: no network logo has validated provenance yet. */
  brand?: (typeof cardBrands)[number] | null;
}
/** Terms that ruled cycles up to `untilCycle`. Changing a card never rewrites these (RF-05). */
export interface CardTerms {
  untilCycle: string;
  closingDay: number;
  dueDay: number;
}
/** What the bank said about a charge it sent; what differs from it was changed by the person. */
export interface ConnectedChargeMark {
  externalId: string;
  chargeId: string;
  cycle?: string;
  categoryId?: string | null;
  /** Code the bank connection gave to the subject, before it became a category here. */
  bankCategory?: string;
  /** The invoice was still open: the bank may correct the charge or withdraw it. */
  provisional?: boolean;
}
export interface Card extends CardDetails {
  connectionReference?: string;
  connectionImports?: ConnectedChargeMark[];
  /**
   * Latest invoice the bank's own total shows as paid. A total carries what was left from earlier
   * invoices, so none up to it owes anything, even when the listed charges differ by a cent.
   */
  settledUntil?: string;
  id: string;
  version: number;
  archived: boolean;
  termsHistory?: CardTerms[];
}
export interface ChargeDetails {
  cardId: string;
  kind: ChargeKind;
  /** Purchase date, or the credit date for a refund. */
  date: string;
  description: string;
  merchant: string;
  /**
   * Full plan (`installmentNumber` null): the total, split across `installments`.
   * Isolated installment: the amount of that single installment; no future ones are invented.
   */
  amount: string;
  installments: number;
  installmentNumber: number | null;
  /** Explicit cycle (YYYY-MM of the closing date) of the first known installment. */
  firstCycle: string;
  categoryId: string | null;
  refundOf: string | null;
  requestId: string | null;
  /** Fingerprint of the statement line that created this charge. */
  externalId?: string | null;
  /**
   * Isolated installments associated as one purchase. The link is revisable, and future
   * installments stay unconfirmed until they appear.
   */
  planGroupId?: string | null;
  /** `inferred`: nobody confirmed the group. `refused`: the person undid it, so it never returns. */
  planLink?: "inferred" | "refused";
  /**
   * The bank registered this credit as the payment of the invoice, and no account here holds the
   * outflow. It settles the invoice: it is neither a refund nor a negative purchase.
   */
  settlement?: true;
}
export interface Charge extends ChargeDetails {
  id: string;
  version: number;
}
export const obligationTypes = ["invoice-installment", "revolving"] as const;
/**
 * Invoice financing and revolving credit are obligations, not purchases: the financed part leaves
 * the invoice and returns in later cycles with the issuer's charges, informed by the user.
 */
export interface Obligation {
  id: string;
  version: number;
  cardId: string;
  type: (typeof obligationTypes)[number];
  /** Invoice whose unpaid part was financed. */
  cycle: string;
  financedAmount: string;
  installments: number;
  installmentAmount: string;
  firstCycle: string;
  note: string;
}
export interface ScheduledItem {
  chargeId: string;
  kind: ChargeKind | "financed-credit" | "invoice-installment" | "revolving";
  description: string;
  number: number;
  of: number;
  cycle: string;
  /** Positive charges, negative credits. */
  amount: string;
  /** True when the installment comes from an informed plan, false for an isolated record. */
  planned: boolean;
  /** Day of the charge; absent when the item has no day of its own, such as a financed balance. */
  date?: string;
}
export interface CardPayment {
  cardId: string;
  /** Null when only the card statement shows the payment. */
  entryId: string | null;
  date: string;
  amount: string;
  accountId: string | null;
  cycle: string;
}

export function addMonths(cycle: string, months: number) {
  const [year, month] = cycle.split("-").map(Number) as [number, number];
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
export function daysInMonth(cycle: string) {
  const [year, month] = cycle.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
const clampDay = (cycle: string, day: number) =>
  `${cycle}-${String(Math.min(day, daysInMonth(cycle))).padStart(2, "0")}`;
type DayTerms = Pick<CardDetails, "closingDay"> & {
  dueDay?: number;
  termsHistory?: CardTerms[];
};
/** Terms in force on a cycle: the earliest revision that still covers it, or the current ones. */
export function termsOn(card: DayTerms, cycle: string) {
  const old = [...(card.termsHistory ?? [])]
    .sort((a, b) => a.untilCycle.localeCompare(b.untilCycle))
    .find((terms) => cycle <= terms.untilCycle);
  return {
    closingDay: old?.closingDay ?? card.closingDay,
    dueDay: old?.dueDay ?? card.dueDay ?? 1,
  };
}
export function closingDate(card: DayTerms, cycle: string) {
  return clampDay(cycle, termsOn(card, cycle).closingDay);
}
/** The due date falls in the cycle month when it is after the closing day, otherwise the next. */
export function dueDate(
  card: DayTerms & Pick<CardDetails, "dueDay">,
  cycle: string,
) {
  const terms = termsOn(card, cycle);
  return clampDay(
    terms.dueDay > terms.closingDay ? cycle : addMonths(cycle, 1),
    terms.dueDay,
  );
}
export function openingDate(card: DayTerms, cycle: string) {
  const previous = closingDate(card, addMonths(cycle, -1));
  const next = new Date(`${previous}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}
/**
 * Suggestion only: a purchase up to and including the closing day belongs to that month's cycle.
 * The user confirms the cycle explicitly; the bank's own boundary rule is never guessed silently.
 */
export function suggestCycle(card: DayTerms, date: string) {
  const month = date.slice(0, 7);
  return date <= closingDate(card, month) ? month : addMonths(month, 1);
}

/** The cycle of an invoice known only by the month it is due. */
export function cycleDueIn(
  card: Pick<CardDetails, "closingDay" | "dueDay">,
  month: string,
) {
  return card.dueDay > card.closingDay ? month : addMonths(month, -1);
}
/**
 * Which invoice each payment settles. The bank's total of a closed invoice already carries what was
 * left from earlier ones, so a payment goes to the invoice of the same value or to the latest closed
 * one still owed; with nothing owed it anticipates the open invoice.
 */
export function settledCycles<T extends { date: string; amount: string }>(
  card: DayTerms & Pick<CardDetails, "dueDay">,
  bills: readonly { cycle: string; closing: string; total: string }[],
  payments: readonly T[],
): { payments: (T & { cycle: string })[]; until: string | null } {
  const known = [...bills]
    .sort((a, b) => a.closing.localeCompare(b.closing))
    .map((bill) => ({ ...bill, owed: new Money(bill.total) }));
  const placed = [...payments]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((payment) => {
      const closed = known
        .filter((bill) => bill.closing <= payment.date)
        .reverse();
      const last = closed[0];
      const bill =
        closed.find((item) =>
          item.owed.minus(payment.amount).abs().lte("0.01"),
        ) ?? (last?.owed.gt("0.01") ? last : undefined);
      if (bill) {
        bill.owed = bill.owed.minus(payment.amount);
        return { ...payment, cycle: bill.cycle };
      }
      const next = known.find((item) => item.closing > payment.date);
      if (next)
        return {
          ...payment,
          // Before the first invoice the bank shows, it paid the one just out of reach.
          cycle: last ? next.cycle : addMonths(next.cycle, -1),
        };
      const open = suggestCycle(card, payment.date);
      const previous = addMonths(open, -1);
      return {
        ...payment,
        cycle:
          !last && payment.date <= dueDate(card, previous) ? previous : open,
      };
    });
  return {
    payments: placed,
    until:
      known
        .filter((bill) => bill.owed.lte("0.01"))
        .map((bill) => bill.cycle)
        .sort()
        .at(-1) ?? null,
  };
}

const cents = (value: string) => BigInt(new Money(value).times(100).toFixed(0));
const fromCents = (value: bigint) => {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  return `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
};
/**
 * Splits a total in centavos. The residual centavos stay in the first installments (one each),
 * so R$ 100,00 in three installments is 33,34 + 33,33 + 33,33 and always sums to the total.
 * The placement of the residual is an implementation choice pending confirmation.
 */
export function splitInstallments(total: string, count: number) {
  const all = cents(total);
  const n = BigInt(count);
  const base = all / n;
  const remainder = Number(all % n);
  return Array.from({ length: count }, (_, index) =>
    fromCents(base + (index < remainder ? 1n : 0n)),
  );
}
export function schedule(
  charge: Pick<
    Charge,
    | "id"
    | "kind"
    | "description"
    | "amount"
    | "installments"
    | "installmentNumber"
    | "firstCycle"
  > &
    Partial<Pick<Charge, "date" | "settlement">>,
): ScheduledItem[] {
  if (charge.settlement) return [];
  const common = {
    chargeId: charge.id,
    kind: charge.kind,
    description: charge.description,
    ...(charge.date ? { date: charge.date } : {}),
  };
  if (charge.kind === "refund")
    return [
      {
        ...common,
        number: 1,
        of: 1,
        cycle: charge.firstCycle,
        amount: fromCents(-cents(charge.amount)),
        planned: false,
      },
    ];
  if (charge.installmentNumber !== null)
    return [
      {
        ...common,
        number: charge.installmentNumber,
        of: charge.installments,
        cycle: charge.firstCycle,
        amount: new Money(charge.amount).toFixed(2),
        planned: false,
      },
    ];
  return splitInstallments(charge.amount, charge.installments).map(
    (amount, index) => ({
      ...common,
      number: index + 1,
      of: charge.installments,
      cycle: addMonths(charge.firstCycle, index),
      amount,
      planned: true,
    }),
  );
}
export function obligationSchedule(obligation: Obligation): ScheduledItem[] {
  const common = {
    chargeId: obligation.id,
    description: obligation.note,
    planned: true,
  };
  return [
    {
      ...common,
      kind: "financed-credit",
      number: 1,
      of: 1,
      cycle: obligation.cycle,
      amount: fromCents(-cents(obligation.financedAmount)),
    },
    ...Array.from(
      { length: obligation.installments },
      (_, index): ScheduledItem => ({
        ...common,
        kind: obligation.type,
        number: index + 1,
        of: obligation.installments,
        cycle: addMonths(obligation.firstCycle, index),
        amount: new Money(obligation.installmentAmount).toFixed(2),
      }),
    ),
  ];
}
/** Charges the issuer adds on top of what was financed; zero when the informed total matches. */
export function obligationCharges(
  obligation: Pick<
    Obligation,
    "financedAmount" | "installments" | "installmentAmount"
  >,
) {
  return new Money(obligation.installmentAmount)
    .times(obligation.installments)
    .minus(obligation.financedAmount)
    .toFixed(2);
}
export function currentCycle(card: DayTerms, today: string) {
  return suggestCycle(card, today);
}

export type InvoiceStatus =
  "open" | "future" | "closed" | "overdue" | "partial" | "paid";
export interface Invoice {
  cardId: string;
  cycle: string;
  opening: string;
  closing: string;
  due: string;
  status: InvoiceStatus;
  items: ScheduledItem[];
  total: string;
  paid: string;
  outstanding: string;
  /** The bank's own total says nothing is left, whatever the listed charges add up to. */
  settled: boolean;
  payments: CardPayment[];
}
export function buildInvoice(
  card: Card,
  cycle: string,
  items: ScheduledItem[],
  payments: CardPayment[],
  today: string,
): Invoice {
  const own = items.filter((item) => item.cycle === cycle);
  const received = payments.filter((item) => item.cycle === cycle);
  const settled = !!card.settledUntil && cycle <= card.settledUntil;
  const total = own.reduce((sum, item) => sum.plus(item.amount), new Money(0));
  const paid = received.reduce(
    (sum, item) => sum.plus(item.amount),
    new Money(0),
  );
  const left = total.minus(paid);
  const outstanding = settled && left.gt(0) ? new Money(0) : left;
  const due = dueDate(card, cycle);
  const now = currentCycle(card, today);
  let status: InvoiceStatus;
  if (cycle > now) status = "future";
  else if (cycle === now) status = "open";
  else if (total.gt(0) && outstanding.lte(0)) status = "paid";
  else if (paid.gt(0) && outstanding.gt(0)) status = "partial";
  else if (outstanding.gt(0) && today > due) status = "overdue";
  else status = "closed";
  // A partially paid invoice that is past due remains partial; the due date stays visible.
  return {
    cardId: card.id,
    cycle,
    opening: openingDate(card, cycle),
    closing: closingDate(card, cycle),
    due,
    status,
    items: own,
    total: total.toFixed(2),
    paid: paid.toFixed(2),
    outstanding: outstanding.toFixed(2),
    settled,
    payments: received,
  };
}
export function invoicesOf(
  card: Card,
  charges: Charge[],
  payments: CardPayment[],
  today: string,
  obligations: readonly Obligation[] = [],
) {
  const items = [
    ...charges.filter((c) => c.cardId === card.id).flatMap(schedule),
    ...obligations
      .filter((o) => o.cardId === card.id)
      .flatMap(obligationSchedule),
  ];
  payments = [
    ...payments.filter((p) => p.cardId === card.id),
    ...charges
      .filter((c) => c.cardId === card.id && c.settlement)
      .map((c) => ({
        cardId: card.id,
        entryId: null,
        date: c.date,
        amount: c.amount,
        accountId: null,
        cycle: c.firstCycle,
      })),
  ];
  const cycles = new Set([
    currentCycle(card, today),
    ...items.map((item) => item.cycle),
    ...payments.map((item) => item.cycle),
  ]);
  return [...cycles]
    .sort((a, b) => b.localeCompare(a))
    .map((cycle) => buildInvoice(card, cycle, items, payments, today));
}
/**
 * Local estimate only: unpaid known invoices plus every later committed installment.
 * The issuer's own used/available limit is a different, informed figure.
 */
export function limitEstimate(card: Card, invoices: Invoice[]) {
  if (card.creditLimit === null) return null;
  const used = invoices.reduce(
    (sum, invoice) =>
      invoice.outstanding.startsWith("-") ? sum : sum.plus(invoice.outstanding),
    new Money(0),
  );
  return {
    limit: new Money(card.creditLimit).toFixed(2),
    used: used.toFixed(2),
    available: new Money(card.creditLimit).minus(used).toFixed(2),
  };
}
export interface MonthViews {
  month: string;
  /** Purchases once, on their purchase date; isolated installments cannot be totalled. */
  consumption: { total: string; count: number; incomplete: boolean };
  /** Installments, charges and credits attributed to the month's cycle. */
  commitments: { total: string; count: number };
  /** Card-payment outflows from accounts, on their effective dates. */
  cash: { total: string; count: number };
  /** The three bases answer different questions and are never added together. */
  separateBases: true;
}
/** Card purchases dated in a period, whole and by category; installments known alone stay out. */
export function periodPurchases(
  charges: readonly Charge[],
  { from, to }: { from: string; to: string },
) {
  const all = charges.filter(
    (c) => c.kind === "purchase" && c.date >= from && c.date <= to,
  );
  const full = all.filter((c) => c.installmentNumber === null);
  const byCategory = new Map<string | null, InstanceType<typeof Money>>();
  for (const { categoryId, amount } of full)
    byCategory.set(
      categoryId,
      (byCategory.get(categoryId) ?? new Money(0)).plus(amount),
    );
  return {
    total: full.reduce((sum, c) => sum.plus(c.amount), new Money(0)).toFixed(2),
    count: full.length,
    incomplete: all.length !== full.length,
    categories: [...byCategory].map(([categoryId, amount]) => ({
      categoryId,
      amount: amount.toFixed(2),
    })),
  };
}
export const monthPurchases = (charges: readonly Charge[], month: string) =>
  periodPurchases(charges, {
    from: `${month}-01`,
    to: `${month}-${daysInMonth(month)}`,
  });
/** The same purchases with every category standing in its group. */
export function groupPurchases(
  purchases: readonly { categoryId: string | null; amount: string }[],
  groupOf: (categoryId: string | null) => string | null,
) {
  const totals = new Map<string | null, InstanceType<typeof Money>>();
  for (const { categoryId, amount } of purchases) {
    const group = groupOf(categoryId);
    totals.set(group, (totals.get(group) ?? new Money(0)).plus(amount));
  }
  return [...totals].map(([categoryId, amount]) => ({
    categoryId,
    amount: amount.toFixed(2),
  }));
}
/**
 * Expenses by category count only what left the accounts: what the cards add goes beside each one,
 * and is null when there is nothing to add.
 */
export const withCardPart = <T extends { categoryId: string | null }>(
  categories: readonly T[],
  purchases:
    readonly { categoryId: string | null; amount: string }[] | null | undefined,
): (T & { onCards: string | null })[] =>
  categories.map((item) => {
    const amount = purchases?.find(
      ({ categoryId }) => categoryId === item.categoryId,
    )?.amount;
    return {
      ...item,
      onCards: amount && new Money(amount).gt(0) ? amount : null,
    };
  });
/**
 * A period with the cards: what was spent wherever it was paid, a purchase on its own day, and what
 * is left of the income. The result of the accounts alone is another figure, and both are shown.
 */
export function withCardSpending(
  totals: { income: string; expense: string },
  onCards: string,
) {
  const spent = new Money(totals.expense).plus(onCards);
  return {
    spent: spent.toFixed(2),
    left: new Money(totals.income).minus(spent).toFixed(2),
  };
}
export function monthViews(
  charges: Charge[],
  payments: CardPayment[],
  month: string,
  cardIds?: Set<string>,
  obligations: readonly Obligation[] = [],
): MonthViews {
  const own = charges.filter((c) => !cardIds || cardIds.has(c.cardId));
  const { total, count, incomplete } = monthPurchases(own, month);
  // Financing is an obligation of the cycle (RF-05): with it, this base matches the invoices.
  const commitments = [
    ...own.flatMap(schedule),
    ...obligations
      .filter((o) => !cardIds || cardIds.has(o.cardId))
      .flatMap(obligationSchedule),
  ].filter((item) => item.cycle === month);
  const cash = payments.filter((p) => p.date.startsWith(month));
  const sum = (values: string[]) =>
    values.reduce((total, v) => total.plus(v), new Money(0)).toFixed(2);
  return {
    month,
    consumption: { total, count, incomplete },
    commitments: {
      total: sum(commitments.map((item) => item.amount)),
      count: commitments.length,
    },
    cash: { total: sum(cash.map((p) => p.amount)), count: cash.length },
    separateBases: true,
  };
}

/** What a change of closing or due day would do to each known invoice, before it is applied. */
export function termsImpact(
  card: Card,
  next: Pick<CardDetails, "closingDay" | "dueDay">,
  fromCycle: string,
  cycles: readonly string[],
) {
  const revised = withNewTerms(card, next, fromCycle);
  return [...cycles].sort().map((cycle) => {
    const closing = closingDate(card, cycle),
      due = dueDate(card, cycle);
    const newClosing = closingDate(revised, cycle),
      newDue = dueDate(revised, cycle);
    return {
      cycle,
      closing,
      due,
      newClosing,
      newDue,
      changes: closing !== newClosing || due !== newDue,
      preserved: cycle < fromCycle,
    };
  });
}
/** Cycles before `fromCycle` keep the terms they were confirmed with. */
export function withNewTerms<T extends Card>(
  card: T,
  next: Pick<CardDetails, "closingDay" | "dueDay">,
  fromCycle: string,
): T {
  const history = (card.termsHistory ?? []).filter(
    (terms) => terms.untilCycle < fromCycle,
  );
  const previous = termsOn(card, addMonths(fromCycle, -1));
  return {
    ...card,
    closingDay: next.closingDay,
    dueDay: next.dueDay,
    termsHistory: [
      ...history,
      { untilCycle: addMonths(fromCycle, -1), ...previous },
    ],
  };
}
export interface InstallmentGroupCandidate {
  chargeIds: string[];
  merchant: string;
  of: number;
  numbers: number[];
  /** The person undid this group: it is no longer offered, only allowed. */
  refused: boolean;
}
const merchantKey = (charge: Charge) =>
  (charge.merchant || charge.description)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/(?:parc(?:ela)?\.?\s*)?\d{1,2}\s*(?:\/|de)\s*\d{1,2}/giu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
/** Same establishment and plan size on the same card. */
const planKey = (charge: Charge) =>
  `${charge.cardId}|${merchantKey(charge)}|${charge.installments}`;
/** Distinct numbers and values within one centavo. */
function onePlan(group: readonly Charge[]) {
  const base = new Money(group[0]!.amount);
  return (
    new Set(group.map((charge) => charge.installmentNumber)).size ===
      group.length &&
    group.every((charge) => base.minus(charge.amount).abs().lte("0.01"))
  );
}
/**
 * Isolated installments that look like one purchase: same establishment and plan size, distinct
 * numbers, values within one centavo. A suggestion; the user confirms the association.
 */
export function installmentCandidates(
  charges: readonly Charge[],
): InstallmentGroupCandidate[] {
  const groups = new Map<string, Charge[]>();
  for (const charge of charges) {
    if (charge.installmentNumber === null || charge.planGroupId) continue;
    const key = planKey(charge);
    groups.set(key, [...(groups.get(key) ?? []), charge]);
  }
  const out: InstallmentGroupCandidate[] = [];
  for (const group of groups.values()) {
    if (group.length < 2 || !onePlan(group)) continue;
    const numbers = group.map((charge) => charge.installmentNumber!);
    out.push({
      chargeIds: group.map((charge) => charge.id),
      merchant: group[0]!.merchant || group[0]!.description,
      of: group[0]!.installments,
      numbers: [...numbers].sort((a, b) => a - b),
      refused: group.some((charge) => charge.planLink === "refused"),
    });
  }
  return out;
}
/** The invoice where installment 1 would be: the same for every installment of one purchase. */
const planStart = (charge: Charge) =>
  addMonths(charge.firstCycle, 1 - charge.installmentNumber!);
/**
 * Associates the isolated purchases that leave no doubt: the evidence of `installmentCandidates`
 * plus invoices that lead back to the same first month, so two equal purchases of different months
 * stay apart. A new installment joins the group its siblings have. Where the person undid a group
 * nothing is associated again, and what the person associated is never undone here.
 */
export function inferInstallmentGroups(
  charges: readonly Charge[],
  cardId: string,
  newId: () => string,
) {
  const parts = charges.filter(
    (charge) =>
      charge.cardId === cardId &&
      charge.kind === "purchase" &&
      charge.installmentNumber !== null &&
      charge.installments > 1,
  );
  // The bank may withdraw an installment or move it to another invoice: such a group is no longer one.
  const inferred = new Map<string, Charge[]>();
  for (const charge of parts)
    if (charge.planGroupId && charge.planLink === "inferred")
      inferred.set(charge.planGroupId, [
        ...(inferred.get(charge.planGroupId) ?? []),
        charge,
      ]);
  for (const [groupId, group] of inferred) {
    const whole = parts.filter((charge) => charge.planGroupId === groupId);
    if (
      whole.length > 1 &&
      new Set(whole.map(planStart)).size === 1 &&
      new Set(whole.map((charge) => charge.installmentNumber)).size ===
        whole.length
    )
      continue;
    for (const charge of group) {
      charge.planGroupId = null;
      delete charge.planLink;
    }
  }
  const plans = new Map<string, Charge[]>();
  for (const charge of parts) {
    const key = `${planKey(charge)}|${planStart(charge)}`;
    plans.set(key, [...(plans.get(key) ?? []), charge]);
  }
  for (const plan of plans.values()) {
    const loose = plan.filter((charge) => !charge.planGroupId);
    const known = new Set(
      plan.flatMap(({ planGroupId }) => (planGroupId ? [planGroupId] : [])),
    );
    if (
      !loose.length ||
      plan.length < 2 ||
      known.size > 1 ||
      plan.some((charge) => charge.planLink === "refused") ||
      !onePlan(plan)
    )
      continue;
    const groupId = [...known][0] ?? newId();
    for (const charge of loose) {
      charge.planGroupId = groupId;
      charge.planLink = "inferred";
    }
  }
}

/** The three collections of the cards module, as stored and synced. */
export interface CardsState {
  cards: Card[];
  charges: Charge[];
  obligations: Obligation[];
}

/** Sum of the refunds already tied to a purchase, optionally leaving one refund out. */
export function refundedOf(
  charges: readonly Pick<Charge, "id" | "refundOf" | "amount">[],
  purchaseId: string,
  except?: string,
) {
  return charges
    .filter((item) => item.refundOf === purchaseId && item.id !== except)
    .reduce((sum, item) => sum.plus(item.amount), new Money(0));
}

/**
 * Why a charge amount cannot be saved: a purchase never goes below its refunds, and a refund never
 * exceeds what is left of its purchase. Shared by the command and the form.
 */
export function chargeAmountProblem(
  amount: string,
  limits: { refunded?: string | null; refundLimit?: string | null },
): "belowRefunded" | "aboveRefundable" | null {
  if (limits.refunded && new Money(amount).lt(limits.refunded))
    return "belowRefunded";
  if (limits.refundLimit && new Money(amount).gt(limits.refundLimit))
    return "aboveRefundable";
  return null;
}

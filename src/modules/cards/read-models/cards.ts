import { sharesOf } from "@/modules/transactions/domain/shares";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import {
  Money,
  normalized,
  type Entry,
  type Label,
} from "@/modules/transactions/domain/ledger";
import { daysBetween } from "@/modules/planning/domain/calendar";
import type { AccountView } from "@/modules/accounts/domain/account";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { parentsOf, subtree } from "@/modules/transactions/domain/categories";
import {
  installmentCandidates,
  invoicesOf,
  limitEstimate,
  monthViews,
  obligationCharges,
  refundedOf,
  type CardPayment,
  type Charge,
  type CardsState,
  type Invoice,
  type MonthViews,
  type ScheduledItem,
} from "../domain/card";

/** Posted card payments recorded in the ledger: cash leaving an account, never consumption. */
export function cardPayments(
  entries: readonly Pick<
    Entry,
    "id" | "date" | "amount" | "accountId" | "status" | "cardPayment"
  >[],
  cardId?: string,
): CardPayment[] {
  return entries
    .filter(
      (entry) =>
        entry.cardPayment &&
        entry.status === "posted" &&
        (!cardId || entry.cardPayment.cardId === cardId),
    )
    .map((entry) => ({
      entryId: entry.id,
      date: entry.date,
      amount: entry.amount,
      accountId: entry.accountId,
      cycle: entry.cardPayment!.cycle,
      cardId: entry.cardPayment!.cardId,
    }));
}

/**
 * What the cards owed on a day: every invoice whose cycle had started, open ones included, with the
 * charges and payments known by then. The only rule for card debt, today or in the past.
 */
export function cardDebtAt(
  cards: readonly { invoices: readonly Invoice[] }[],
  date: string,
) {
  return cards
    .flatMap(({ invoices }) => invoices)
    .filter((invoice) => invoice.opening <= date)
    .reduce((sum, invoice) => {
      if (
        invoice.settled &&
        date >= invoice.due &&
        invoice.payments.every((payment) => payment.date <= date)
      )
        return sum;
      const charged = invoice.items
        .filter(
          (item) => invoice.closing <= date || !item.date || item.date <= date,
        )
        .reduce((total, item) => total.plus(item.amount), new Money(0));
      const owed = invoice.payments
        .filter((payment) => payment.date <= date)
        .reduce((left, payment) => left.minus(payment.amount), charged);
      return owed.gt(0) ? sum.plus(owed) : sum;
    }, new Money(0))
    .toFixed(2);
}

/** Closed and still owed; one with nothing left, or paid in excess, asks for nothing. */
const isPending = (invoice: Pick<Invoice, "status" | "outstanding">) =>
  ["closed", "overdue", "partial"].includes(invoice.status) &&
  new Money(invoice.outstanding).gt(0);

/** The estimated limit with the size of what takes it: owed now, the open cycle and the rest. */
function cardLimit(card: CardsState["cards"][number], invoices: Invoice[]) {
  const limit = limitEstimate(card, invoices);
  if (!limit) return null;
  const pending = pendingOutstanding(invoices.filter(isPending));
  const open = pendingOutstanding(
    invoices.filter((item) => item.status === "open"),
  );
  const future = new Money(limit.used).minus(pending).minus(open).toFixed(2);
  return {
    ...limit,
    /** Percent of the limit in use, for the state of the bar. */
    usedShare: sharesOf({ used: limit.used }, limit.limit).used,
    shares: sharesOf({ pending, open, future }, limit.limit),
  };
}

/** The state of each card today, and the first of the later cycles with something in it. */
function cardStandings(
  state: CardsState,
  payments: CardPayment[],
  today: string,
) {
  return state.cards.map((card) => {
    const invoices = invoicesOf(
      card,
      state.charges,
      payments,
      today,
      state.obligations,
    );
    const open = invoices.find((item) => item.status === "open") ?? null;
    const pending = invoices.filter(isPending);
    return {
      card,
      open,
      pending,
      next:
        invoices
          .filter((item) => item.status === "future")
          .sort((a, b) => a.cycle.localeCompare(b.cycle))[0] ?? null,
      limit: cardLimit(card, invoices),
      nextDue: pending.map((item) => item.due).sort()[0] ?? open?.due ?? null,
    };
  });
}

/** Each card with its open invoice, the ones still owed, its limit and next due date. */
export const cardOverview = (...input: Parameters<typeof cardStandings>) =>
  cardStandings(...input).map(({ next, ...item }) => {
    void next;
    return item;
  });

/** A statement still to be paid, in the order in which they ask for money. */
export interface DueInvoice {
  cardId: string;
  nickname: string;
  institutionId: string | null;
  payAccountId: string | null;
  cycle: string;
  /** Until the due date; negative once it has passed. */
  days: number;
  closing: string;
  due: string;
  amount: string;
  /** `installments`: a later cycle, that so far only has what was already divided. */
  state: "overdue" | "closed" | "open" | "installments";
}

/** How many statements the list reaches for before leaving out later cycles. */
const shownDue = 4;

/** Of each card in use, what is owed, the open statement and the next one that has something. */
export function dueInvoices(
  standings: ReturnType<typeof cardStandings>,
  today: string,
): DueInvoice[] {
  const invoices = standings
    .filter(({ card }) => !card.archived)
    .flatMap(({ card, pending, open, next }) =>
      [...pending, ...(open ? [open] : []), ...(next ? [next] : [])]
        .filter((invoice) => new Money(invoice.outstanding).gt(0))
        .map((invoice) => ({
          cardId: card.id,
          nickname: card.nickname,
          institutionId: card.institutionId,
          payAccountId: card.payAccountId,
          cycle: invoice.cycle,
          days: daysBetween(today, invoice.due),
          closing: invoice.closing,
          due: invoice.due,
          amount: invoice.outstanding,
          state:
            invoice.status === "overdue"
              ? ("overdue" as const)
              : invoice.status === "open"
                ? ("open" as const)
                : invoice.status === "future"
                  ? ("installments" as const)
                  : ("closed" as const),
        })),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  // What is owed or still open always shows; later cycles only fill a short list.
  const certain = invoices.filter(({ state }) => state !== "installments");
  const later = invoices
    .filter(({ state }) => state === "installments")
    .slice(0, Math.max(0, shownDue - certain.length));
  return invoices.filter(
    (invoice) => invoice.state !== "installments" || later.includes(invoice),
  );
}

export interface CardsCollectionItem {
  card: Pick<
    CardsState["cards"][number],
    | "id"
    | "nickname"
    | "institutionId"
    | "last4"
    | "product"
    | "closingDay"
    | "dueDay"
    | "archived"
  > & { brand: CardsState["cards"][number]["brand"] | null };
  open: Pick<Invoice, "closing" | "total"> | null;
  pending: Pick<Invoice, "outstanding">[];
  limit: ReturnType<typeof cardLimit>;
}
export interface CardsCollection {
  overview: CardsCollectionItem[];
  /** The cards in use together, in the order in which their statements are due. */
  due: {
    invoices: DueInvoice[];
    /** What the other statements add up to, besides the first; later cycles stay out. */
    others: string;
    /** Whether all of those are still receiving purchases. */
    othersOpen: boolean;
  };
  views: MonthViews;
  /** The statement paid in the month, when it was a single one. */
  paidInvoice: { cycle: string; institutionId: string | null } | null;
  obligationTotal: string | null;
}

/** The Cards collection for a month, limited to the fields that page shows. */
export function cardsCollection(
  state: CardsState,
  payments: CardPayment[],
  month: string,
  today: string,
): CardsCollection {
  const cards = cardStandings(state, payments, today);
  const invoices = dueInvoices(cards, today);
  const others = invoices
    .slice(1)
    .filter((invoice) => invoice.state !== "installments");
  const paid = payments.filter((payment) => payment.date.startsWith(month));
  const paidCard = state.cards.find((card) => card.id === paid[0]?.cardId);
  const overview = cards.map(({ card, open, pending, limit }) => ({
    card: {
      id: card.id,
      nickname: card.nickname,
      institutionId: card.institutionId,
      last4: card.last4,
      product: card.product,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      brand: card.brand ?? null,
      archived: card.archived,
    },
    open: open ? { closing: open.closing, total: open.total } : null,
    pending: pending.map((invoice) => ({ outstanding: invoice.outstanding })),
    limit,
  }));
  const views = monthViews(
    state.charges,
    payments,
    month,
    undefined,
    state.obligations,
  );
  const obligationItems = state.cards.flatMap((card) =>
    invoicesOf(card, state.charges, payments, today, state.obligations)
      .filter((invoice) => invoice.cycle === month)
      .flatMap((invoice) => invoice.items)
      .filter((item) =>
        ["financed-credit", "invoice-installment", "revolving"].includes(
          item.kind,
        ),
      ),
  );
  const obligationTotal = obligationItems.length
    ? obligationItems
        .reduce((sum, item) => sum.plus(item.amount), new Money(0))
        .toFixed(2)
    : null;
  return {
    overview,
    due: {
      invoices,
      others: pendingOutstanding(
        others.map(({ amount }) => ({ outstanding: amount })),
      ),
      othersOpen: others.every((invoice) => invoice.state === "open"),
    },
    views,
    paidInvoice:
      paid.length === 1 && paidCard
        ? { cycle: paid[0]!.cycle, institutionId: paidCard.institutionId }
        : null,
    obligationTotal,
  };
}

/** Invoices for one card, newest cycle first, with its charges and obligations. */
export function cardInvoices(
  state: CardsState,
  payments: CardPayment[],
  cardId: string,
  today: string,
) {
  const card = state.cards.find((item) => item.id === cardId);
  if (!card) throw new ApplicationFailure("notFound");
  const invoices = invoicesOf(
    card,
    state.charges,
    payments,
    today,
    state.obligations,
  );
  const charges = state.charges
    .filter((item) => item.cardId === cardId && !item.settlement)
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    card,
    invoices,
    limit: cardLimit(card, invoices),
    current: currentInvoice(invoices)?.cycle ?? null,
    charges,
    obligations: state.obligations
      .filter((item) => item.cardId === cardId)
      .map((item) => ({ ...item, charges: obligationCharges(item) })),
    installmentCandidates: installmentCandidates(charges),
    today,
  };
}

/** Every card with all its invoices, from one consistent state. */
export function allCardInvoices(
  state: CardsState,
  payments: CardPayment[],
  today: string,
) {
  return {
    today,
    cards: state.cards.map((card) => ({
      card,
      invoices: invoicesOf(
        card,
        state.charges,
        payments,
        today,
        state.obligations,
      ),
    })),
    charges: state.charges,
  };
}

/** Month views of every card or of one; an unknown card is `notFound`. */
export function cardMonthViews(
  state: CardsState,
  payments: CardPayment[],
  query: { month?: string; cardId?: string },
  today: string,
) {
  const month = query.month ?? today.slice(0, 7);
  if (query.cardId && !state.cards.some((item) => item.id === query.cardId))
    throw new ApplicationFailure("notFound");
  const ids = query.cardId ? new Set([query.cardId]) : undefined;
  return monthViews(
    state.charges,
    payments.filter((item) => !ids || ids.has(item.cardId)),
    month,
    ids,
    state.obligations,
  );
}

/** What is still owed on the closed, overdue and partial invoices of a card. */
export function pendingOutstanding(
  pending: readonly Pick<Invoice, "outstanding">[],
) {
  return pending
    .reduce((sum, item) => sum.plus(item.outstanding), new Money(0))
    .toFixed(2);
}

/** The invoice a card is about today: the first one to pay or, with none owed, the open one. */
export function currentInvoice<
  I extends Pick<Invoice, "status" | "due" | "outstanding">,
>(invoices: readonly I[]) {
  return (
    invoices
      .filter((item) => isPending(item) && new Money(item.outstanding).gt(0))
      .sort((a, b) => a.due.localeCompare(b.due))[0] ??
    invoices.find((item) => item.status === "open") ??
    null
  );
}

const sumOf = (items: readonly ScheduledItem[]) =>
  items.reduce((sum, item) => sum.plus(item.amount), new Money(0));

/** Figures an invoice card shows: whether it is owed, financed credit and installments back. */
export function invoiceFigures(
  invoice: Pick<Invoice, "outstanding" | "items">,
) {
  const financed = invoice.items.filter(
    (item) => item.kind === "financed-credit",
  );
  const returning = invoice.items.filter(
    (item) => item.kind === "invoice-installment" || item.kind === "revolving",
  );
  return {
    owed: new Money(invoice.outstanding).gt(0),
    financed,
    returning,
    financedTotal: financed.length ? sumOf(financed).abs().toFixed(2) : null,
    returningTotal: returning.length ? sumOf(returning).toFixed(2) : null,
  };
}

/** What a purchase has had refunded so far and what can still be refunded. */
export function chargeRefunds(
  charges: readonly Pick<Charge, "id" | "refundOf" | "amount">[],
  charge: Pick<Charge, "id" | "amount">,
) {
  const refunded = refundedOf(charges, charge.id);
  return {
    refunded: refunded.toFixed(2),
    remaining: new Money(charge.amount).minus(refunded).toFixed(2),
  };
}

export interface RefundablePurchase {
  id: string;
  label: string;
  /** What this refund may still credit to the purchase. */
  available: string;
  /** Also searched, and not in the label. */
  merchant?: string;
  amount?: string;
}
/**
 * Purchases a refund can point to. Labels carry the date rather than the amount: select options
 * are plain text and would otherwise reveal values in privacy mode.
 */
export function refundablePurchases(
  charges: readonly Pick<
    Charge,
    "id" | "kind" | "amount" | "refundOf" | "description" | "date" | "merchant"
  >[],
  formatDay: (date: string) => string,
  editing?: Pick<Charge, "id" | "refundOf">,
): RefundablePurchase[] {
  return charges
    .filter((charge) => charge.kind === "purchase")
    .map((charge) => ({
      id: charge.id,
      label: `${charge.description} · ${formatDay(charge.date)}`,
      merchant: charge.merchant,
      amount: charge.amount,
      remaining: new Money(charge.amount).minus(
        refundedOf(charges, charge.id, editing?.id),
      ),
    }))
    .filter(({ id, remaining }) => remaining.gt(0) || id === editing?.refundOf)
    .map(({ remaining, ...purchase }) => ({
      ...purchase,
      available: remaining.toFixed(2),
    }));
}

/** Whether a text has every word typed, or one of the amounts starts with the number typed. */
export function typedMatcher(typed: string) {
  const words = normalized(typed).split(" ").filter(Boolean);
  // "1.234,5" and "1,234.5" both mean the start of 1234.50.
  const number = /^(?:r\$\s*)?(\d[\d.,]*?)(?:[.,](\d{0,2}))?$/iu.exec(
    typed.trim(),
  );
  const start =
    number &&
    number[1]!.replace(/\D/g, "") +
      (number[2] === undefined ? "" : `.${number[2]}`);
  return (text: string, amounts: readonly string[]) => {
    const known = normalized(text);
    return (
      words.every((word) => known.includes(word)) ||
      (!!start && amounts.some((amount) => amount.startsWith(start)))
    );
  };
}

/** Purchases found by name, merchant, day or amount. A short list: typing more brings the rest. */
export function matchingPurchases(
  purchases: readonly RefundablePurchase[],
  typed: string,
  limit = 20,
) {
  const matches = typedMatcher(typed);
  return purchases
    .filter(({ label, merchant = "", amount = "" }) =>
      matches(`${label} ${merchant}`, [amount]),
    )
    .slice(0, limit);
}

type CreditFields = Omit<Charge, "requestId">;
/** Credits without a purchase that could be the refund of this one, the newest first. */
export function linkableCredits(
  charges: readonly CreditFields[],
  purchase: Pick<Charge, "id" | "cardId" | "amount" | "date">,
) {
  const { remaining } = chargeRefunds(charges, purchase);
  return charges
    .filter(
      (charge) =>
        charge.kind === "refund" &&
        !charge.refundOf &&
        !charge.settlement &&
        charge.cardId === purchase.cardId &&
        charge.date >= purchase.date &&
        new Money(charge.amount).lte(remaining),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The credit as it is, now tied to its purchase. */
export const refundLinkDetails = (credit: CreditFields, refundOf: string) => ({
  kind: "refund" as const,
  date: credit.date,
  description: credit.description,
  merchant: credit.merchant,
  amount: credit.amount,
  installments: 1,
  installmentNumber: null,
  firstCycle: credit.firstCycle,
  categoryId: null,
  refundOf,
});

/**
 * Preview of an invoice financing or revolving credit as typed: the total to be paid, the charges
 * (what is paid beyond what was financed) and whether it finances more than the invoice owes.
 */
export function obligationPreview(input: {
  financed: string | null;
  installment: string | null;
  count: number | null;
  outstanding: string;
}) {
  const { financed, installment, count, outstanding } = input;
  const complete = financed !== null && installment !== null && count !== null;
  return {
    total: complete ? new Money(installment).times(count).toFixed(2) : null,
    charges: complete
      ? obligationCharges({
          financedAmount: financed,
          installments: count,
          installmentAmount: installment,
        })
      : null,
    financed: financed === null ? null : new Money(financed).toFixed(2),
    aboveOutstanding:
      financed === null ? false : new Money(financed).gt(outstanding),
  };
}

/**
 * The card detail screen, shared by the card and charge pages: its invoices with their payments,
 * the charges without import bookkeeping, and the active accounts and categories its forms offer.
 */
export function cardDetailPage(
  view: ReturnType<typeof cardInvoices>,
  accounts: readonly Pick<
    AccountView,
    "id" | "nickname" | "archived" | "institutionId" | "type"
  >[],
  labels: readonly Pick<Label, "id" | "name" | "type" | "icon" | "parentId">[],
) {
  const card = { ...view.card };
  delete card.connectionReference;
  delete card.connectionImports;
  return {
    card,
    invoices: view.invoices.map(
      ({
        cycle,
        status,
        opening,
        closing,
        due,
        total,
        paid,
        outstanding,
        items,
        payments,
      }) => ({
        cycle,
        status,
        opening,
        closing,
        due,
        total,
        paid,
        outstanding,
        items,
        paidShare: sharesOf({ paid }, total).paid,
        payments: payments.map(({ entryId, date, amount }) => ({
          entryId,
          date,
          amount,
        })),
      }),
    ),
    limit: view.limit,
    current: view.current,
    charges: view.charges.map(({ requestId, externalId, ...charge }) => {
      void requestId;
      void externalId;
      return charge;
    }),
    obligations: view.obligations,
    installmentCandidates: view.installmentCandidates,
    today: view.today,
    accounts: accounts
      .filter((account) => !account.archived)
      .map(({ id, nickname, institutionId, type }) => ({
        id,
        nickname,
        institutionId,
        type,
      })),
    categories: labels
      .filter((label) => label.type === "category")
      .map(({ id, name, type, icon, parentId }) => ({
        id,
        name,
        type,
        icon,
        parentId,
      })),
  };
}

/**
 * What a card has in a category and in what is inside it, the newest first. `uncategorizedCategory` asks for the purchases
 * still without one: a fee or a refund has none to miss.
 */
export function chargesInCategory<
  T extends Pick<Charge, "categoryId" | "kind" | "date">,
>(
  charges: readonly T[],
  categoryId: string,
  categories: readonly Pick<Label, "id" | "parentId">[],
) {
  const within = subtree(categoryId, parentsOf(categories));
  return charges
    .filter((charge) =>
      categoryId === uncategorizedCategory
        ? !charge.categoryId && charge.kind === "purchase"
        : !!charge.categoryId && within.has(charge.categoryId),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The cards with purchases in a category, and how many. */
export function cardsWithCategory(
  { cards, charges }: Pick<CardsState, "cards" | "charges">,
  categoryId: string,
  categories: readonly Pick<Label, "id" | "parentId">[],
) {
  return cards.flatMap(({ id, nickname }) => {
    const count = chargesInCategory(
      charges.filter((charge) => charge.cardId === id),
      categoryId,
      categories,
    ).length;
    return count ? [{ id, nickname, count }] : [];
  });
}

/**
 * What was bought on the cards between two days, by the day of the purchase, whichever invoice pays
 * for it. A single installment typed by hand is not a purchase of that day.
 */
export function purchasesBetween<
  T extends Pick<Charge, "kind" | "date" | "amount" | "installmentNumber">,
>(charges: readonly T[], from: string, to: string) {
  const items = charges.filter(
    (charge) =>
      charge.kind === "purchase" &&
      charge.installmentNumber === null &&
      charge.date >= from &&
      charge.date <= to,
  );
  return {
    items,
    total: items
      .reduce((sum, charge) => sum.plus(charge.amount), new Money(0))
      .toFixed(2),
  };
}

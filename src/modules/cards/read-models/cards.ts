import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { Money, type Entry } from "@/modules/transactions/domain/ledger";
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

/** Each card with its open invoice, the ones still owed, its limit and next due date. */
export function cardOverview(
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
    const pending = invoices.filter((item) =>
      ["closed", "overdue", "partial"].includes(item.status),
    );
    return {
      card,
      open,
      pending,
      limit: limitEstimate(card, invoices),
      nextDue: pending.map((item) => item.due).sort()[0] ?? open?.due ?? null,
    };
  });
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
  limit: NonNullable<ReturnType<typeof limitEstimate>> | null;
  nextDue: string | null;
}
export interface CardsCollection {
  overview: CardsCollectionItem[];
  views: MonthViews;
  obligationTotal: string | null;
}

/** The Cards collection for a month, limited to the fields that page shows. */
export function cardsCollection(
  state: CardsState,
  payments: CardPayment[],
  month: string,
  today: string,
): CardsCollection {
  const overview = cardOverview(state, payments, today).map(
    ({ card, open, pending, limit, nextDue }) => ({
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
      nextDue,
    }),
  );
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
  return { overview, views, obligationTotal };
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
    .filter((item) => item.cardId === cardId)
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    card,
    invoices,
    limit: limitEstimate(card, invoices),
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
}
/**
 * Purchases a refund can point to. Labels carry the date rather than the amount: select options
 * are plain text and would otherwise reveal values in privacy mode.
 */
export function refundablePurchases(
  charges: readonly Pick<
    Charge,
    "id" | "kind" | "amount" | "refundOf" | "description" | "date"
  >[],
  formatDay: (date: string) => string,
  editing?: Pick<Charge, "id" | "refundOf">,
): RefundablePurchase[] {
  return charges
    .filter((charge) => charge.kind === "purchase")
    .map((charge) => ({
      id: charge.id,
      label: `${charge.description} · ${formatDay(charge.date)}`,
      remaining: new Money(charge.amount).minus(
        refundedOf(charges, charge.id, editing?.id),
      ),
    }))
    .filter(({ id, remaining }) => remaining.gt(0) || id === editing?.refundOf)
    .map(({ id, label, remaining }) => ({
      id,
      label,
      available: remaining.toFixed(2),
    }));
}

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
  accounts: readonly { id: string; nickname: string; archived: boolean }[],
  labels: readonly { id: string; name: string; type: string }[],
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
        payments: payments.map(({ entryId, date, amount }) => ({
          entryId,
          date,
          amount,
        })),
      }),
    ),
    limit: view.limit,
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
      .map(({ id, nickname }) => ({ id, nickname })),
    categories: labels
      .filter((label) => label.type === "category")
      .map(({ id, name }) => ({ id, name })),
  };
}

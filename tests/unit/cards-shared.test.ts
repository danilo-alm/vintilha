import { describe, expect, it } from "vitest";
import {
  addCharge,
  addObligation,
  changeCard,
  createCard,
  createCardWithInvoice,
  removeCharge,
  updateCharge,
} from "@/modules/cards/commands/cards";
import {
  chargeAmountProblem,
  type CardDetails,
  type CardsState,
} from "@/modules/cards/domain/card";
import {
  cardPayments,
  currentInvoice,
  chargeRefunds,
  invoiceFigures,
  obligationPreview,
  pendingOutstanding,
  linkableCredits,
  matchingPurchases,
  refundLinkDetails,
  refundablePurchases,
} from "@/modules/cards/read-models/cards";
import {
  isPositive,
  positiveAmount,
} from "@/modules/transactions/read-models/amounts";

let counter = 0;
const context = {
  today: "2026-11-12",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const cardDetails: CardDetails = {
  nickname: "Cartão sintético",
  institutionId: null,
  last4: null,
  product: "",
  closingDay: 10,
  dueDay: 20,
  creditLimit: "1000.00",
  payAccountId: null,
  currency: "BRL",
};
const empty = (): CardsState => ({ cards: [], charges: [], obligations: [] });
const purchase = (amount: string) => ({
  kind: "purchase" as const,
  date: "2026-11-05",
  description: "Compra sintética",
  merchant: "Loja",
  amount,
  installments: 1,
  installmentNumber: null,
  firstCycle: "2026-11",
  categoryId: null,
  refundOf: null,
});
const refund = (amount: string, refundOf: string) => ({
  ...purchase(amount),
  kind: "refund" as const,
  refundOf,
});

describe("card commands", () => {
  it("creates a card once per connection reference", () => {
    const state = empty();
    const first = createCard(
      state,
      { details: cardDetails, connectionReference: "ref-1" },
      context,
    );
    expect(
      createCard(
        state,
        { details: cardDetails, connectionReference: "ref-1" },
        context,
      ),
    ).toBe(first);
    expect(state.cards).toHaveLength(1);
  });

  it("starts a card with what its current statement already has", () => {
    const state = empty();
    const card = createCardWithInvoice(
      state,
      {
        ...cardDetails,
        openInvoice: { amount: "900.00", description: "Compras anteriores" },
      },
      context,
    );
    expect(state.cards).toEqual([card]);
    expect(card).not.toHaveProperty("openInvoice");
    // The 10th has passed: what is open closes in December.
    expect(state.charges).toEqual([
      expect.objectContaining({
        cardId: card.id,
        kind: "purchase",
        amount: "900.00",
        date: "2026-11-12",
        firstCycle: "2026-12",
        categoryId: null,
      }),
    ]);
  });

  it("names a stale card in the conflict", () => {
    const state = empty();
    const card = createCard(state, { details: cardDetails }, context);
    expect(() =>
      changeCard(
        state,
        {
          id: card.id,
          change: { action: "archive", version: 7, archived: true },
        },
        context,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "conflict",
        subject: { collection: "cards.cards", id: card.id },
      }),
    );
  });

  it("refunds a purchase to the cent and never beyond it", () => {
    const state = empty();
    const card = createCard(state, { details: cardDetails }, context);
    const bought = addCharge(
      state,
      {
        cardId: card.id,
        requestId: context.newId(),
        details: purchase("100.00"),
      },
      context,
    );
    addCharge(
      state,
      {
        cardId: card.id,
        requestId: context.newId(),
        details: refund("99.99", bought.id),
      },
      context,
    );
    expect(() =>
      addCharge(
        state,
        {
          cardId: card.id,
          requestId: context.newId(),
          details: refund("0.02", bought.id),
        },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
    expect(
      addCharge(
        state,
        {
          cardId: card.id,
          requestId: context.newId(),
          details: refund("0.01", bought.id),
        },
        context,
      ),
    ).toMatchObject({ amount: "0.01" });
    expect(chargeRefunds(state.charges, bought)).toEqual({
      refunded: "100.00",
      remaining: "0.00",
    });
    // A refunded purchase cannot go below its refunds nor leave them orphaned.
    expect(() =>
      updateCharge(state, {
        cardId: card.id,
        chargeId: bought.id,
        version: 0,
        details: purchase("99.99"),
      }),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
    expect(() =>
      removeCharge(state, { cardId: card.id, chargeId: bought.id, version: 0 }),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
  });

  it("answers a repeated request with the first charge and refuses a different one", () => {
    const state = empty();
    const card = createCard(state, { details: cardDetails }, context);
    const requestId = context.newId();
    const first = addCharge(
      state,
      { cardId: card.id, requestId, details: purchase("10.00") },
      context,
    );
    expect(
      addCharge(
        state,
        { cardId: card.id, requestId, details: purchase("10.00") },
        context,
      ),
    ).toBe(first);
    expect(() =>
      addCharge(
        state,
        { cardId: card.id, requestId, details: purchase("10.01") },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
  });

  it("finances only what the invoice still owes, once per request", () => {
    const state = empty();
    const card = createCard(state, { details: cardDetails }, context);
    const input = {
      cardId: card.id,
      outstanding: "500.00",
      requestId: context.newId(),
      type: "invoice-installment" as const,
      cycle: "2026-10",
      financedAmount: "500.00",
      installments: 3,
      installmentAmount: "180.00",
      firstCycle: "2026-11",
      note: "",
    };
    expect(() =>
      addObligation(state, { ...input, financedAmount: "500.01" }),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
    const obligation = addObligation(state, input);
    expect(addObligation(state, input)).toBe(obligation);
    expect(state.obligations).toHaveLength(1);
  });
});

describe("card read models and shared rules", () => {
  it("tells the form the same amount problems the command refuses", () => {
    expect(chargeAmountProblem("9.99", { refunded: "10.00" })).toBe(
      "belowRefunded",
    );
    expect(chargeAmountProblem("10.00", { refunded: "10.00" })).toBeNull();
    expect(chargeAmountProblem("0.02", { refundLimit: "0.01" })).toBe(
      "aboveRefundable",
    );
    expect(chargeAmountProblem("0.01", { refundLimit: "0.01" })).toBeNull();
  });

  it("lists refundable purchases with what each can still credit", () => {
    const charges = [
      {
        id: "p",
        kind: "purchase" as const,
        amount: "50.00",
        refundOf: null,
        description: "A",
        merchant: "Loja sintética",
        date: "2026-11-01",
      },
      {
        id: "r",
        kind: "refund" as const,
        amount: "49.99",
        refundOf: "p",
        description: "B",
        merchant: "",
        date: "2026-11-02",
      },
      {
        id: "q",
        kind: "purchase" as const,
        amount: "5.00",
        refundOf: null,
        description: "C",
        merchant: "",
        date: "2026-11-03",
      },
    ];
    const purchases = refundablePurchases(charges, (day) => day);
    expect(purchases).toMatchObject([
      { id: "p", label: "A · 2026-11-01", available: "0.01" },
      { id: "q", label: "C · 2026-11-03", available: "5.00" },
    ]);
    // Found by name, merchant without accents, day or the start of the amount.
    const found = (typed: string) =>
      matchingPurchases(purchases, typed).map(({ id }) => id);
    expect(found("")).toEqual(["p", "q"]);
    expect(found("loja SINTETICA")).toEqual(["p"]);
    expect(found("c 11-03")).toEqual(["q"]);
    expect(found("R$ 50,0")).toEqual(["p"]);
    expect(found("5")).toEqual(["p", "q"]);
    expect(
      matchingPurchases(
        [{ id: "k", label: "K", available: "1.00", amount: "1234.50" }],
        "1.234,5",
      ),
    ).toHaveLength(1);
    expect(found("nada")).toEqual([]);
    expect(matchingPurchases(purchases, "", 1)).toHaveLength(1);
    // Editing a refund frees its own amount.
    expect(
      refundablePurchases(charges, (day) => day, { id: "r", refundOf: "p" })[0],
    ).toMatchObject({ available: "50.00" });
  });

  it("offers for a purchase only the loose credits that could be its refund", () => {
    const base = {
      version: 1,
      cardId: "card",
      merchant: "",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
    };
    const bought = {
      ...base,
      id: "p",
      kind: "purchase" as const,
      date: "2026-11-05",
      description: "Compra",
      amount: "50.00",
    };
    const credit = {
      ...base,
      id: "ok",
      kind: "refund" as const,
      date: "2026-11-06",
      description: "Crédito",
      amount: "50.00",
    };
    const charges = [
      bought,
      credit,
      { ...credit, id: "above", amount: "50.01" },
      { ...credit, id: "before", date: "2026-11-04" },
      { ...credit, id: "payment", settlement: true as const },
      { ...credit, id: "other", cardId: "another" },
    ];
    expect(linkableCredits(charges, bought).map(({ id }) => id)).toEqual([
      "ok",
    ]);
    expect(
      linkableCredits(
        [...charges, { ...credit, id: "tied", amount: "0.01", refundOf: "p" }],
        bought,
      ),
    ).toEqual([]);
    expect(refundLinkDetails(credit, "p")).toMatchObject({
      kind: "refund",
      amount: "50.00",
      firstCycle: "2026-11",
      refundOf: "p",
    });
  });

  it("sums what is owed and the obligation lines of an invoice exactly", () => {
    expect(
      pendingOutstanding([{ outstanding: "0.10" }, { outstanding: "0.20" }]),
    ).toBe("0.30");
    expect(
      invoiceFigures({
        outstanding: "0.00",
        items: [
          { kind: "financed-credit", amount: "-300.00" },
          { kind: "invoice-installment", amount: "110.11" },
          { kind: "revolving", amount: "0.02" },
          { kind: "purchase", amount: "5.00" },
        ] as never,
      }),
    ).toMatchObject({
      owed: false,
      financedTotal: "300.00",
      returningTotal: "110.13",
    });
    expect(invoiceFigures({ outstanding: "0.01", items: [] })).toMatchObject({
      owed: true,
      financedTotal: null,
      returningTotal: null,
    });
  });

  it("previews a financing as typed, flagging more than the invoice owes", () => {
    expect(
      obligationPreview({
        financed: "500",
        installment: "180.00",
        count: 3,
        outstanding: "499.99",
      }),
    ).toEqual({
      total: "540.00",
      charges: "40.00",
      financed: "500.00",
      aboveOutstanding: true,
    });
    expect(
      obligationPreview({
        financed: null,
        installment: "1.00",
        count: 2,
        outstanding: "1.00",
      }),
    ).toEqual({
      total: null,
      charges: null,
      financed: null,
      aboveOutstanding: false,
    });
  });

  it("reads only posted card payments, optionally of one card", () => {
    const entry = (cardId: string, status: "posted" | "pending") => ({
      id: `${cardId}-${status}`,
      date: "2026-11-20",
      amount: "10.00",
      accountId: "a",
      status,
      cardPayment: { cardId, cycle: "2026-11" },
    });
    expect(
      cardPayments(
        [entry("x", "posted"), entry("x", "pending"), entry("y", "posted")],
        "x",
      ),
    ).toEqual([
      {
        entryId: "x-posted",
        date: "2026-11-20",
        amount: "10.00",
        accountId: "a",
        cycle: "2026-11",
        cardId: "x",
      },
    ]);
  });

  it("accepts typed amounts with a decimal comma and refuses zero", () => {
    expect(positiveAmount(" 1.234,5 ".replace(".", ""))).toBe("1234.5");
    expect(positiveAmount("0,00")).toBeNull();
    expect(positiveAmount("abc")).toBeNull();
    expect(isPositive("0.01")).toBe(true);
    expect(isPositive("0.00")).toBe(false);
    expect(isPositive(undefined)).toBe(false);
  });
});

describe("the invoice a card is about", () => {
  const invoice = (status: string, due: string, outstanding: string) =>
    ({ status, due, outstanding }) as never as Parameters<
      typeof currentInvoice
    >[0][number];
  it("is the first one to pay, then the open one, never a paid one", () => {
    const open = invoice("open", "2026-12-20", "10.00");
    const late = invoice("overdue", "2026-10-20", "30.00");
    const closed = invoice("closed", "2026-11-20", "20.00");
    const settled = invoice("closed", "2026-09-20", "0.00");
    const paid = invoice("paid", "2026-08-20", "0.00");
    expect(currentInvoice([open, closed, late, settled, paid])).toBe(late);
    expect(currentInvoice([paid, settled, open])).toBe(open);
    expect(currentInvoice([paid])).toBeNull();
  });
});

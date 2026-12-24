import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Balances } from "@/modules/balances/application/balances";
import { Cards, type CardsState } from "@/modules/cards/application/cards";
import { importCharges } from "@/modules/cards/commands/cards";
import {
  Investments,
  type InvestmentsState,
} from "@/modules/investments/application/investments";
import { Ledger } from "@/modules/transactions/application/ledger";
import { MemoryState, memoryRepository } from "./memory-state";

const today = "2026-11-12";
const now = `${today}T12:00:00.000Z`;
const code = (value: string) => expect.objectContaining({ code: value });
const account = (nickname: string, type = "checking") => ({
  nickname,
  institutionId: "bb",
  type,
  currency: "BRL",
  favorite: false,
});

async function setup() {
  const workspace = new SyntheticWorkspace();
  const session = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => now,
  });
  const memory = new MemoryState<CardsState>(
    { cards: [], charges: [], obligations: [] },
    ["charges", "obligations"],
  );
  const cards = new Cards(
    workspace,
    memoryRepository(memory, workspace),
    workspace,
    workspace,
    {
      id: randomUUID,
      now: () => "2026-11-10T12:00:00.000Z",
      today: () => today,
    },
  );
  return { workspace, session, accounts, ledger, cards, memory };
}

describe("card corrections", () => {
  const cardInput = {
    nickname: "Cartão Sintético",
    institutionId: "nubank",
    last4: "1234",
    product: "",
    closingDay: 10,
    dueDay: 17,
    creditLimit: "5000.00",
    payAccountId: null,
    currency: "BRL",
  };
  const purchase = (extra: object = {}) => ({
    kind: "purchase",
    date: "2026-10-20",
    description: "Compra",
    merchant: "Loja",
    amount: "100.00",
    installments: 1,
    installmentNumber: null,
    firstCycle: "2026-11",
    categoryId: null,
    refundOf: null,
    ...extra,
  });
  async function withCard() {
    const context = await setup();
    const { session, cards } = context;
    const card = await cards.create(session, cardInput);
    const add = (details: object) =>
      cards.addCharge(session, card.id, {
        requestId: randomUUID(),
        details,
      });
    const refund = (of: string, amount = "40.00") =>
      add(
        purchase({
          kind: "refund",
          refundOf: of,
          amount,
          description: "Estorno",
        }),
      );
    return { ...context, card, add, refund };
  }
  it("edits a charge with the version it read", async () => {
    const { cards, session, card, add } = await withCard();
    const charge = await add(purchase());
    const edited = await cards.updateCharge(session, card.id, charge.id, {
      version: charge.version,
      details: purchase({ amount: "120.00", description: "Corrigida" }),
    });
    expect(edited).toMatchObject({
      amount: "120.00",
      description: "Corrigida",
    });
  });
  it("detects a stale edit", async () => {
    const { cards, session, card, add } = await withCard();
    const charge = await add(purchase());
    await expect(
      cards.updateCharge(session, card.id, charge.id, {
        version: charge.version + 5,
        details: purchase(),
      }),
    ).rejects.toEqual(code("conflict"));
  });
  it("cannot turn a purchase into a refund", async () => {
    const { cards, session, card, add } = await withCard();
    const charge = await add(purchase());
    await expect(
      cards.updateCharge(session, card.id, charge.id, {
        version: charge.version,
        details: purchase({
          kind: "refund",
          refundOf: charge.id,
          amount: "1.00",
        }),
      }),
    ).rejects.toEqual(code("invalid"));
  });
  it("cannot shrink a purchase below what was already refunded", async () => {
    const { cards, session, card, add, refund } = await withCard();
    const charge = await add(purchase());
    await refund(charge.id);
    await expect(
      cards.updateCharge(session, card.id, charge.id, {
        version: charge.version,
        details: purchase({ amount: "39.99" }),
      }),
    ).rejects.toEqual(code("invalid"));
    await expect(
      cards.updateCharge(session, card.id, charge.id, {
        version: charge.version,
        details: purchase({ amount: "40.00" }),
      }),
    ).resolves.toMatchObject({ amount: "40.00" });
  });
  it("cannot raise a refund above what the purchase has left", async () => {
    const { cards, session, card, add, refund } = await withCard();
    const charge = await add(purchase());
    const edited = await refund(charge.id);
    const details = (amount: string) =>
      purchase({ kind: "refund", refundOf: charge.id, amount });
    await expect(
      cards.updateCharge(session, card.id, edited.id, {
        version: edited.version,
        details: details("100.01"),
      }),
    ).rejects.toEqual(code("invalid"));
    await expect(
      cards.updateCharge(session, card.id, edited.id, {
        version: edited.version,
        details: details("100.00"),
      }),
    ).resolves.toMatchObject({ amount: "100.00" });
  });
  it("cannot move a refund to a purchase of another card", async () => {
    const { cards, session, card, add, refund } = await withCard();
    const own = await add(purchase());
    const edited = await refund(own.id);
    const other = await cards.create(session, cardInput);
    const foreign = await cards.addCharge(session, other.id, {
      requestId: randomUUID(),
      details: purchase(),
    });
    await expect(
      cards.updateCharge(session, card.id, edited.id, {
        version: edited.version,
        details: purchase({
          kind: "refund",
          refundOf: foreign.id,
          amount: "1.00",
        }),
      }),
    ).rejects.toEqual(code("notFound"));
  });
  it("cannot reach a charge through another card's address", async () => {
    const { cards, session, card, add } = await withCard();
    const charge = await add(purchase());
    const other = await cards.create(session, cardInput);
    await expect(
      cards.updateCharge(session, other.id, charge.id, {
        version: charge.version,
        details: purchase(),
      }),
    ).rejects.toEqual(code("notFound"));
    await expect(
      cards.removeCharge(session, other.id, charge.id, {
        version: charge.version,
      }),
    ).rejects.toEqual(code("notFound"));
    expect(card.id).not.toBe(other.id);
  });
  it("keeps a purchase while it has refunds: the credit would be orphaned", async () => {
    const { cards, session, card, add, refund } = await withCard();
    const charge = await add(purchase());
    const credit = await refund(charge.id);
    await expect(
      cards.removeCharge(session, card.id, charge.id, {
        version: charge.version,
      }),
    ).rejects.toEqual(code("conflict"));
    await cards.removeCharge(session, card.id, credit.id, {
      version: credit.version,
    });
    await expect(
      cards.removeCharge(session, card.id, charge.id, {
        version: charge.version,
      }),
    ).resolves.toEqual({ id: charge.id });
  });
  it.each(["updateCharge", "removeCharge"] as const)(
    "%s validates its input",
    async (action) => {
      const { cards, session, card } = await withCard();
      await expect(
        cards[action](session, card.id, randomUUID(), {}),
      ).rejects.toEqual(code("invalid"));
    },
  );

  describe("invoice financing", () => {
    const obligation = (extra: object = {}) => ({
      requestId: randomUUID(),
      type: "invoice-installment",
      cycle: "2026-10",
      financedAmount: "50.00",
      installments: 3,
      installmentAmount: "20.00",
      firstCycle: "2026-11",
      note: "",
      ...extra,
    });
    async function withClosedInvoice() {
      const context = await withCard();
      await context.add(purchase({ firstCycle: "2026-10" }));
      return context;
    }
    it("finances what a closed invoice owes, once per request", async () => {
      const { cards, session, card } = await withClosedInvoice();
      const input = obligation();
      const first = await cards.addObligation(session, card.id, input);
      const retry = await cards.addObligation(session, card.id, input);
      expect(retry.id).toBe(first.id);
    });
    it("cannot finance more than the invoice owes", async () => {
      const { cards, session, card } = await withClosedInvoice();
      await expect(
        cards.addObligation(
          session,
          card.id,
          obligation({ financedAmount: "100.01" }),
        ),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot finance an invoice that is still open", async () => {
      const { cards, session, card, add } = await withCard();
      await add(purchase({ firstCycle: "2026-12" }));
      await expect(
        cards.addObligation(
          session,
          card.id,
          obligation({ cycle: "2026-12", firstCycle: "2027-01" }),
        ),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot finance an invoice that does not exist", async () => {
      const { cards, session, card } = await withCard();
      await expect(
        cards.addObligation(
          session,
          card.id,
          obligation({ cycle: "2020-01", firstCycle: "2020-02" }),
        ),
      ).rejects.toEqual(code("notFound"));
    });
    it.each([
      ["payments starting before the invoice", { firstCycle: "2026-10" }],
      [
        "revolving credit in installments",
        { type: "revolving", installments: 2 },
      ],
      ["an empty installment count", { installments: 0 }],
    ])("refuses %s", async (_, change) => {
      const { cards, session, card } = await withClosedInvoice();
      await expect(
        cards.addObligation(session, card.id, obligation(change)),
      ).rejects.toEqual(code("invalid"));
    });
    it("removes only from its own card", async () => {
      const { cards, session, card } = await withClosedInvoice();
      const { id } = await cards.addObligation(session, card.id, obligation());
      const other = await cards.create(session, cardInput);
      await expect(
        cards.removeObligation(session, other.id, id),
      ).rejects.toEqual(code("notFound"));
      await expect(
        cards.removeObligation(session, card.id, id),
      ).resolves.toEqual({ id });
    });
  });

  describe("linking isolated installments", () => {
    const part = (number: number, total = 3) =>
      purchase({ installments: total, installmentNumber: number });
    it("links and unlinks, restoring isolated records", async () => {
      const { cards, session, card, add } = await withCard();
      const one = await add(part(1));
      const two = await add(part(2));
      const { groupId, chargeIds } = await cards.linkInstallments(
        session,
        card.id,
        { chargeIds: [one.id, two.id] },
      );
      expect(chargeIds).toEqual([one.id, two.id]);
      await expect(
        cards.unlinkInstallments(session, card.id, groupId),
      ).resolves.toEqual({ groupId });
      await expect(
        cards.unlinkInstallments(session, card.id, groupId),
      ).rejects.toEqual(code("notFound"));
    });
    it.each([
      ["the same installment twice", [1, 1], 3],
      ["different plans", [1, 2], null],
    ])("refuses %s", async (_, [first, second], total) => {
      const { cards, session, card, add } = await withCard();
      const one = await add(part(first!, 3));
      const two = await add(part(second!, total ?? 4));
      await expect(
        cards.linkInstallments(session, card.id, {
          chargeIds: [one.id, two.id],
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("refuses a charge that is not a numbered installment", async () => {
      const { cards, session, card, add } = await withCard();
      const one = await add(part(1));
      const loose = await add(purchase({ installments: 3 }));
      await expect(
        cards.linkInstallments(session, card.id, {
          chargeIds: [one.id, loose.id],
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot link what is already linked", async () => {
      const { cards, session, card, add } = await withCard();
      const [one, two, three] = [
        await add(part(1)),
        await add(part(2)),
        await add(part(3)),
      ];
      await cards.linkInstallments(session, card.id, {
        chargeIds: [one.id, two.id],
      });
      await expect(
        cards.linkInstallments(session, card.id, {
          chargeIds: [two.id, three.id],
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot reach into another card", async () => {
      const { cards, session, card, add } = await withCard();
      const one = await add(part(1));
      const two = await add(part(2));
      const other = await cards.create(session, cardInput);
      await expect(
        cards.linkInstallments(session, other.id, {
          chargeIds: [one.id, two.id],
        }),
      ).rejects.toEqual(code("notFound"));
      expect(card.id).toBeTruthy();
    });
    it("needs at least two", async () => {
      const { cards, session, card } = await withCard();
      await expect(
        cards.linkInstallments(session, card.id, {
          chargeIds: [randomUUID()],
        }),
      ).rejects.toEqual(code("invalid"));
    });
  });

  describe("statement import", () => {
    const line = (externalId: string, extra: object = {}) => ({
      externalId,
      date: "2026-10-20",
      description: "Linha",
      merchant: "",
      amount: "10.00",
      credit: false,
      cycle: "2026-11",
      installments: 1,
      installmentNumber: null,
      ...extra,
    });
    const importLines = (
      memory: MemoryState<CardsState>,
      cardId: string,
      lines: ReturnType<typeof line>[],
    ) =>
      memory.change(null, (state) =>
        importCharges(state, { cardId, lines }, { newId: randomUUID }),
      );
    it("is idempotent by the line's fingerprint", async () => {
      const { card, memory } = await withCard();
      const first = await importLines(memory, card.id, [line("a")]);
      const second = await importLines(memory, card.id, [line("a"), line("b")]);
      expect(second.get("a")).toBe(first.get("a"));
      expect(second.size).toBe(2);
    });
    it("records a credit as an unassociated refund", async () => {
      const { card, memory } = await withCard();
      const created = await importLines(memory, card.id, [
        line("c", { credit: true, installments: 5, installmentNumber: 2 }),
      ]);
      const { charges } = await memory.read();
      const charge = charges.find((item) => item.id === created.get("c"))!;
      expect(charge).toMatchObject({
        kind: "refund",
        installments: 1,
        installmentNumber: null,
        refundOf: null,
      });
    });
    it("refuses a card that is not in this space", async () => {
      const { memory } = await withCard();
      await expect(
        importLines(memory, randomUUID(), [line("a")]),
      ).rejects.toEqual(code("notFound"));
    });
  });

  it("previews new closing days without changing past invoices", async () => {
    const { cards, session, card, add } = await withCard();
    await add(purchase({ firstCycle: "2026-11" }));
    const preview = await cards.termsPreview(session, card.id, {
      closingDay: 5,
      dueDay: 12,
      fromCycle: "2026-12",
    });
    expect(preview.fromCycle).toBe("2026-12");
    await expect(
      cards.termsPreview(session, card.id, {
        closingDay: 40,
        dueDay: 12,
        fromCycle: "2026-12",
      }),
    ).rejects.toEqual(code("invalid"));
  });
  it("gives an overview of each card", async () => {
    const { cards, session, card, add } = await withCard();
    await add(purchase({ firstCycle: "2026-10" }));
    const overview = await cards.overview(session);
    expect(overview).toHaveLength(1);
    expect(overview[0]!.card.id).toBe(card.id);
    expect(overview[0]!.pending.length).toBeGreaterThan(0);
  });
});

describe("investment operations", () => {
  async function withPosition() {
    const context = await setup();
    const { workspace, accounts, session, cards, ledger } = context;
    const balances = new Balances(
      workspace,
      { list: async () => [] } as never,
      workspace,
      workspace,
      () => now,
    );
    const memory = new MemoryState<InvestmentsState>(
      {
        assets: [],
        declarations: [],
        quotes: [],
        incomes: [],
        items: [],
        operations: [],
        events: [],
      },
      ["operations", "events"],
    );
    const investments = new Investments(
      workspace,
      { read: () => memory.read(), change: (c, f) => memory.change(c, f) },
      workspace,
      workspace,
      balances,
      cards,
      { id: randomUUID, today: () => today, now: () => now },
    );
    void ledger;
    const broker = await accounts.create(
      session,
      account("Corretora", "investment"),
    );
    const asset = await investments.createAsset(session, {
      name: "Fundo Sintético",
      ticker: "FICT11",
      assetClass: "fii",
      listed: true,
      currency: "BRL",
    });
    const details = (extra: object = {}) => ({
      assetId: asset.id,
      accountId: broker.id,
      type: "buy",
      date: "2026-10-01",
      quantity: "10",
      unitPrice: "100",
      costs: "1.00",
      note: "",
      ...extra,
    });
    const add = (extra: object = {}) =>
      investments.addOperation(session, details(extra));
    return { ...context, investments, broker, asset, details, add };
  }
  it("totals costs against a purchase and a sale in opposite directions", async () => {
    const { investments, session, add } = await withPosition();
    await add();
    await add({ type: "sell", quantity: "4", date: "2026-10-02" });
    const [sale, purchase] = await investments.operations(session);
    expect(purchase!.total).toBe("1001.00");
    expect(sale!.total).toBe("399.00");
  });
  it("cannot sell more than the position holds", async () => {
    const { add } = await withPosition();
    await add();
    await expect(
      add({ type: "sell", quantity: "10.00000001", date: "2026-10-02" }),
    ).rejects.toEqual(code("invalid"));
  });
  it("cannot sell before buying, even if the later purchase covers it", async () => {
    const { add } = await withPosition();
    await add({ date: "2026-10-10" });
    await expect(
      add({ type: "sell", quantity: "1", date: "2026-10-01" }),
    ).rejects.toEqual(code("invalid"));
  });
  it("cannot record on a plain checking account", async () => {
    const { add, accounts, session } = await withPosition();
    const checking = await accounts.create(session, account("Corrente"));
    await expect(add({ accountId: checking.id })).rejects.toEqual(
      code("invalid"),
    );
  });
  it("cannot record on someone else's account", async () => {
    const { add } = await withPosition();
    await expect(add({ accountId: randomUUID() })).rejects.toEqual(
      code("notFound"),
    );
  });
  it("cannot record an unknown asset", async () => {
    const { add } = await withPosition();
    await expect(add({ assetId: randomUUID() })).rejects.toEqual(
      code("notFound"),
    );
  });
  it.each([
    ["a zero quantity", { quantity: "0" }],
    ["an unknown operation", { type: "short" }],
    ["an impossible date", { date: "2026-02-30" }],
  ])("refuses %s", async (_, change) => {
    const { add } = await withPosition();
    await expect(add(change)).rejects.toEqual(code("invalid"));
  });
  it("keeps a purchase that a later sale depends on", async () => {
    const { investments, session, add } = await withPosition();
    const purchase = await add();
    await add({ type: "sell", date: "2026-10-02" });
    await expect(
      investments.removeOperation(session, purchase.id),
    ).rejects.toEqual(code("conflict"));
  });
  it("removes a sale, freeing the position", async () => {
    const { investments, session, add } = await withPosition();
    await add();
    const sale = await add({ type: "sell", date: "2026-10-02" });
    await expect(
      investments.removeOperation(session, sale.id),
    ).resolves.toEqual({ id: sale.id });
    await expect(investments.removeOperation(session, sale.id)).rejects.toEqual(
      code("notFound"),
    );
  });
  describe("editing", () => {
    it("revises with the version it read", async () => {
      const { investments, session, add, details } = await withPosition();
      const operation = await add();
      const changed = await investments.changeOperation(session, operation.id, {
        version: operation.version,
        details: details({ quantity: "20" }),
      });
      expect(changed.quantity).toBe("20");
      expect(changed.id).toBe(operation.id);
    });
    it("detects a stale version", async () => {
      const { investments, session, add, details } = await withPosition();
      const operation = await add();
      await expect(
        investments.changeOperation(session, operation.id, {
          version: operation.version + 1,
          details: details(),
        }),
      ).rejects.toEqual(code("conflict"));
    });
    it("cannot shrink a purchase below what was sold", async () => {
      const { investments, session, add, details } = await withPosition();
      const operation = await add();
      await add({ type: "sell", quantity: "8", date: "2026-10-02" });
      await expect(
        investments.changeOperation(session, operation.id, {
          version: operation.version,
          details: details({ quantity: "7" }),
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("keeps the origin of an imported operation", async () => {
      const { investments, session, add, details } = await withPosition();
      const operation = await add();
      const changed = await investments.changeOperation(session, operation.id, {
        version: operation.version,
        details: details({ note: "corrigida" }),
      });
      expect(changed.source).toBe("manual");
    });
    it("cannot move an operation to a plain checking account", async () => {
      const { investments, session, add, details, accounts } =
        await withPosition();
      const operation = await add();
      const checking = await accounts.create(session, account("Corrente"));
      await expect(
        investments.changeOperation(session, operation.id, {
          version: operation.version,
          details: details({ accountId: checking.id }),
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot move an operation to an account outside this space", async () => {
      const { investments, session, add, details } = await withPosition();
      const operation = await add();
      await expect(
        investments.changeOperation(session, operation.id, {
          version: operation.version,
          details: details({ accountId: randomUUID() }),
        }),
      ).rejects.toEqual(code("notFound"));
    });
    it("moves a free purchase between investment accounts", async () => {
      const { investments, session, add, details, accounts } =
        await withPosition();
      const operation = await add();
      const other = await accounts.create(
        session,
        account("Outra corretora", "investment"),
      );
      const moved = await investments.changeOperation(session, operation.id, {
        version: operation.version,
        details: details({ accountId: other.id }),
      });
      expect(moved.accountId).toBe(other.id);
    });
    it("cannot strand a sale by moving its purchase to another asset", async () => {
      const { investments, session, add, details } = await withPosition();
      const purchase = await add();
      await add({ type: "sell", quantity: "8", date: "2026-10-02" });
      const otherAsset = await investments.createAsset(session, {
        name: "Outro Fundo",
        ticker: "OUTR11",
        assetClass: "fii",
        listed: true,
        currency: "BRL",
      });
      await expect(
        investments.changeOperation(session, purchase.id, {
          version: purchase.version,
          details: details({ assetId: otherAsset.id }),
        }),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot strand a sale by moving its purchase to another account", async () => {
      const { investments, session, add, details, accounts } =
        await withPosition();
      const purchase = await add();
      await add({ type: "sell", quantity: "8", date: "2026-10-02" });
      const other = await accounts.create(
        session,
        account("Outra corretora", "investment"),
      );
      await expect(
        investments.changeOperation(session, purchase.id, {
          version: purchase.version,
          details: details({ accountId: other.id }),
        }),
      ).rejects.toEqual(code("invalid"));
    });
  });
  describe("price entry and the operation's quote", () => {
    const quotesOf = async (
      investments: Awaited<ReturnType<typeof withPosition>>["investments"],
      session: string,
      assetId: string,
    ) => (await investments.asset(session, assetId)).quotes;
    it("derives the unit price of a buy from the traded total, without the costs", async () => {
      const { investments, session, add, asset } = await withPosition();
      const operation = await add({
        quantity: "3",
        unitPrice: null,
        grossTotal: "100.00",
        costs: "4.90",
        recordQuote: true,
      });
      // 100 / 3 rounded half-even to the six places of a price; the costs stay out of it.
      expect(operation.unitPrice).toBe("33.333333");
      expect(operation.grossTotal).toBe("100.00");
      expect(operation.quote).toEqual({
        outcome: "recorded",
        date: "2026-10-01",
        price: "33.333333",
      });
      const [listed] = await investments.operations(session, asset.id);
      // The note's total stays the reference: 3 × 33.333333 would read 99.999999.
      expect(listed!.total).toBe("104.90");
      expect(await quotesOf(investments, session, asset.id)).toMatchObject([
        {
          date: "2026-10-01",
          price: "33.333333",
          nature: "manual",
          source: "operation",
        },
      ]);
    });
    it("records a typed unit price as it is, never divided again", async () => {
      const { investments, session, add, asset } = await withPosition();
      const operation = await add({ unitPrice: "12.5", recordQuote: true });
      expect(operation.unitPrice).toBe("12.5");
      expect(operation.quote).toMatchObject({
        outcome: "recorded",
        price: "12.5",
      });
      expect(await quotesOf(investments, session, asset.id)).toMatchObject([
        { price: "12.5", nature: "manual" },
      ]);
    });
    it("creates no quote when the person kept the suggested price", async () => {
      const { investments, session, add, asset } = await withPosition();
      const operation = await add({ unitPrice: "12.5" });
      expect(operation.quote).toBeNull();
      expect(await quotesOf(investments, session, asset.id)).toEqual([]);
    });
    it("keeps the day's existing quote and says so", async () => {
      const { investments, session, add, asset } = await withPosition();
      await investments.addQuote(session, {
        assetId: asset.id,
        date: "2026-10-01",
        price: "11",
        nature: "close",
        source: "Corretora",
      });
      const operation = await add({ unitPrice: "12.5", recordQuote: true });
      expect(operation.quote).toEqual({
        outcome: "kept",
        date: "2026-10-01",
        existing: { price: "11", nature: "close", source: "Corretora" },
      });
      expect(await quotesOf(investments, session, asset.id)).toMatchObject([
        { price: "11", nature: "close" },
      ]);
    });
    it("records the quote on the edited operation's date", async () => {
      const { investments, session, add, details, asset } =
        await withPosition();
      const operation = await add();
      const changed = await investments.changeOperation(session, operation.id, {
        version: operation.version,
        details: details({
          date: "2026-10-03",
          unitPrice: null,
          grossTotal: "250.00",
          recordQuote: true,
        }),
      });
      expect(changed.unitPrice).toBe("25");
      expect(changed.quote).toMatchObject({
        outcome: "recorded",
        date: "2026-10-03",
      });
      expect(await quotesOf(investments, session, asset.id)).toHaveLength(1);
    });
    it.each([
      ["both prices", { grossTotal: "100.00" }],
      ["no price", { unitPrice: null }],
      [
        "a total on a sale",
        { type: "sell", unitPrice: null, grossTotal: "10.00" },
      ],
      ["a zero total", { unitPrice: null, grossTotal: "0.00" }],
      // 0.01 over 100 million units rounds to a zero price.
      [
        "a total too small for its quantity",
        { unitPrice: null, grossTotal: "0.01", quantity: "100000000" },
      ],
    ])("refuses %s", async (_, extra) => {
      const { add } = await withPosition();
      await expect(add(extra)).rejects.toEqual(code("invalid"));
    });
  });
  describe("corporate events", () => {
    const split = (asset: string, extra: object = {}) => ({
      assetId: asset,
      type: "split",
      date: "2026-10-05",
      factorFrom: "1",
      factorTo: "2",
      note: "",
      ...extra,
    });
    it("multiplies the position from its date on", async () => {
      const { investments, session, add, asset } = await withPosition();
      await add();
      await investments.addEvent(session, split(asset.id));
      await expect(
        add({ type: "sell", quantity: "20", date: "2026-10-06" }),
      ).resolves.toBeDefined();
    });
    it("does not grant units before its date", async () => {
      const { investments, session, add, asset } = await withPosition();
      await add();
      await investments.addEvent(session, split(asset.id));
      await expect(
        add({ type: "sell", quantity: "20", date: "2026-10-02" }),
      ).rejects.toEqual(code("invalid"));
    });
    it("keeps an event whose units a later sale already used", async () => {
      const { investments, session, add, asset } = await withPosition();
      await add();
      const event = await investments.addEvent(session, split(asset.id));
      await add({ type: "sell", quantity: "20", date: "2026-10-06" });
      await expect(investments.removeEvent(session, event.id)).rejects.toEqual(
        code("conflict"),
      );
    });
    it("refuses a reverse split that would strand an existing sale", async () => {
      const { investments, session, add, asset } = await withPosition();
      await add();
      await add({ type: "sell", quantity: "9", date: "2026-10-06" });
      await expect(
        investments.addEvent(
          session,
          split(asset.id, {
            type: "reverse-split",
            factorFrom: "10",
            factorTo: "1",
          }),
        ),
      ).rejects.toEqual(code("conflict"));
    });
    it("removes a free event and lists by asset", async () => {
      const { investments, session, asset } = await withPosition();
      const event = await investments.addEvent(session, split(asset.id));
      expect(await investments.events(session, asset.id)).toHaveLength(1);
      expect(await investments.events(session, randomUUID())).toEqual([]);
      await investments.removeEvent(session, event.id);
      expect(await investments.events(session)).toEqual([]);
      await expect(investments.removeEvent(session, event.id)).rejects.toEqual(
        code("notFound"),
      );
    });
    it.each([
      ["a zero factor", { factorTo: "0" }],
      ["an unknown type", { type: "merger" }],
    ])("refuses %s", async (_, change) => {
      const { investments, session, asset } = await withPosition();
      await expect(
        investments.addEvent(session, split(asset.id, change)),
      ).rejects.toEqual(code("invalid"));
    });
    it("refuses an unknown asset", async () => {
      const { investments, session } = await withPosition();
      await expect(
        investments.addEvent(session, split(randomUUID())),
      ).rejects.toEqual(code("notFound"));
    });
  });
  describe("broker file", () => {
    const file = (accountId: string, lines: string[], apply = false) => ({
      requestId: randomUUID(),
      content: ["d;t;o;q;p;c", ...lines].join("\n"),
      accountId,
      apply,
      delimiter: ";" as const,
      hasHeader: true,
      dateFormat: "dd/mm/yyyy" as const,
      decimalSeparator: "," as const,
      mapping: { date: 0, ticker: 1, type: 2, quantity: 3, price: 4, costs: 5 },
    });
    const buy = "01/10/2026;FICT11;C;10;100,00;1,00";
    it("previews without recording", async () => {
      const { investments, session, broker } = await withPosition();
      const preview = await investments.importOperations(
        session,
        file(broker.id, [buy, "01/10/2026;XXXX3;C;1;1,00;0"]),
      );
      expect(preview.counts).toEqual({ new: 1, duplicate: 0, rejected: 1 });
      expect(await investments.operations(session)).toEqual([]);
    });
    it("records once, whatever the number of imports", async () => {
      const { investments, session, broker } = await withPosition();
      await investments.importOperations(session, file(broker.id, [buy], true));
      const again = await investments.importOperations(
        session,
        file(broker.id, [buy], true),
      );
      expect(again.counts).toEqual({ new: 0, duplicate: 1, rejected: 0 });
      const operations = await investments.operations(session);
      expect(operations).toHaveLength(1);
      expect(operations[0]).toMatchObject({ source: "import", costs: "1.00" });
    });
    it("records nothing when a line would make the position negative", async () => {
      const { investments, session, broker } = await withPosition();
      await expect(
        investments.importOperations(
          session,
          file(broker.id, [buy, "02/10/2026;FICT11;V;99;100,00;0"], true),
        ),
      ).rejects.toEqual(code("invalid"));
      expect(await investments.operations(session)).toEqual([]);
    });
    it("refuses a plain checking account", async () => {
      const { investments, session, accounts } = await withPosition();
      const checking = await accounts.create(session, account("Corrente"));
      await expect(
        investments.importOperations(session, file(checking.id, [buy])),
      ).rejects.toEqual(code("invalid"));
    });
  });
});

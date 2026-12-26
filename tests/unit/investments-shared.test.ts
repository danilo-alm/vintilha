import { describe, expect, it } from "vitest";
import {
  addIncome,
  addOperation,
  addQuote,
  changeNetWorthItem,
  createAsset,
  createNetWorthItem,
  priced,
  recordMarketQuotes,
  removeOperation,
} from "@/modules/investments/commands/investments";
import type { InvestmentsState } from "@/modules/investments/domain/state";
import { windowChange } from "@/modules/investments/domain/market";
import {
  assetDetailPage,
  installmentsSum,
  investmentsHomePage,
  marketReferencePrice,
  monthEnds,
  netWorthDates,
  netWorthScreen,
  portfolioView,
  positionShares,
  withPositions,
} from "@/modules/investments/read-models/investments";
import {
  invoicesOf,
  type Card,
  type Charge,
} from "@/modules/cards/domain/card";
import { sameDecimal } from "@/modules/transactions/read-models/amounts";

let counter = 0;
const context = {
  now: "2026-11-12T10:00:00.000Z",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const empty = (): InvestmentsState => ({
  assets: [],
  declarations: [],
  quotes: [],
  incomes: [],
  items: [],
  operations: [],
  events: [],
});
const account = "11111111-1111-4111-8111-111111111111";
const withAsset = () => {
  const state = empty();
  const asset = createAsset(
    state,
    {
      details: {
        name: "Ativo sintético",
        ticker: "SINT3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      } as never,
    },
    context,
  );
  return { state, asset };
};
const operation = (
  assetId: string,
  type: "buy" | "sell",
  quantity: string,
  date: string,
  extra: Record<string, unknown> = {},
) =>
  ({
    assetId,
    accountId: account,
    type,
    date,
    quantity,
    unitPrice: "10.00",
    grossTotal: null,
    costs: "0.00",
    note: "",
    ...extra,
  }) as never;

describe("investment commands", () => {
  it("derives the unit price from the traded total to six places", () => {
    expect(
      priced({ unitPrice: null, grossTotal: "86420.13", quantity: "3" }),
    ).toMatchObject({ unitPrice: "28806.71" });
    expect(
      priced({ unitPrice: null, grossTotal: "1.00", quantity: "7" }),
    ).toMatchObject({ unitPrice: "0.142857" });
    expect(() =>
      priced({ unitPrice: null, grossTotal: "0.01", quantity: "100000000" }),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
  });

  it("never lets a sale or a removal leave a position negative", () => {
    const { state, asset } = withAsset();
    addOperation(
      state,
      operation(asset.id, "buy", "10", "2026-10-01"),
      context,
    );
    expect(() =>
      addOperation(
        state,
        operation(asset.id, "sell", "10.00000001", "2026-10-02"),
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
    const { operation: sale } = addOperation(
      state,
      operation(asset.id, "sell", "10", "2026-10-02"),
      context,
    );
    const buy = state.operations.find((item) => item.type === "buy")!;
    expect(() => removeOperation(state, { id: buy.id })).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
    removeOperation(state, { id: sale.id });
    expect(state.operations).toHaveLength(1);
  });

  it("records the typed price as the day's quote unless the day already has one", () => {
    const { state, asset } = withAsset();
    const first = addOperation(
      state,
      operation(asset.id, "buy", "1", "2026-10-01", { recordQuote: true }),
      context,
    );
    expect(first.quote).toEqual({
      outcome: "recorded",
      date: "2026-10-01",
      price: "10.00",
    });
    const second = addOperation(
      state,
      operation(asset.id, "buy", "1", "2026-10-01", {
        recordQuote: true,
        unitPrice: "11.00",
      }),
      context,
    );
    expect(second.quote).toMatchObject({ outcome: "kept" });
    expect(state.quotes).toHaveLength(1);
  });

  it("keeps an existing quote when market prices are recorded", () => {
    const { state, asset } = withAsset();
    addQuote(
      state,
      {
        assetId: asset.id,
        date: "2026-11-10",
        price: "20.00",
        nature: "manual",
        source: "Pessoa",
      } as never,
      context,
    );
    const candidate = (date: string) => ({
      assetId: asset.id,
      date,
      price: "21.00",
      nature: "close" as const,
      source: "Mercado",
    });
    expect(
      recordMarketQuotes(
        state,
        {
          looked: [
            {
              assetId: asset.id,
              status: "found",
              failure: null,
              candidate: candidate("2026-11-10"),
            },
            {
              assetId: asset.id,
              status: "found",
              failure: null,
              candidate: candidate("2026-11-11"),
            },
            {
              assetId: asset.id,
              status: "not-found",
              failure: null,
              candidate: null,
            },
            {
              assetId: asset.id,
              status: "found",
              failure: null,
              candidate: null,
            },
          ],
        },
        context,
      ).map((item) => item.outcome),
    ).toEqual(["kept", "recorded", "not-found", "unavailable"]);
    expect(state.quotes.map((q) => q.price)).toEqual(["20.00", "21.00"]);
  });

  it("keeps the previous valuation of a net worth item in its history", () => {
    const state = empty();
    const item = createNetWorthItem(
      state,
      {
        side: "asset",
        kind: "vehicle",
        name: "Carro sintético",
        value: "50000.00",
        valueDate: "2026-01-01",
        principal: null,
        note: "",
        debt: null,
      } as never,
      context,
    );
    changeNetWorthItem(
      state,
      {
        id: item.id,
        change: {
          action: "edit",
          version: 0,
          details: { ...item, value: "48000.00", valueDate: "2026-11-01" },
        } as never,
      },
      context,
    );
    expect(state.items[0]!.history).toEqual([
      { date: "2026-01-01", value: "50000.00", recordedAt: context.now },
    ]);
  });
});

describe("investment read models", () => {
  it("values only what has a price and never adds missing values as zero", () => {
    const { state, asset } = withAsset();
    addOperation(state, operation(asset.id, "buy", "3", "2026-10-01"), context);
    expect(portfolioView(state, "2026-11-12")).toMatchObject({
      total: null,
      partial: true,
      withoutPrice: [asset.id],
    });
    addQuote(
      state,
      {
        assetId: asset.id,
        date: "2026-11-10",
        price: "33.33",
        nature: "manual",
        source: "Pessoa",
      } as never,
      context,
    );
    expect(portfolioView(state, "2026-11-12")).toMatchObject({
      total: "99.99",
      partial: false,
    });
  });

  it("lists month ends ending today", () => {
    expect(monthEnds("2026-03-15", 3)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-15",
    ]);
  });

  it("sums remaining installments and rounds market prices to storable ones", () => {
    expect(
      installmentsSum({
        installmentAmount: "333.33",
        installmentsRemaining: 3,
      }),
    ).toBe("999.99");
    const valid = (value: string) =>
      /^(0|[1-9]\d*)(\.\d{1,6})?$/.test(value) && /[1-9]/.test(value);
    expect(marketReferencePrice("12.3456785", valid)).toBe("12.345678");
    expect(marketReferencePrice("0.0000001", valid)).toBeNull();
    expect(marketReferencePrice(12, valid)).toBeNull();
    expect(sameDecimal("10", "10.00")).toBe(true);
    expect(sameDecimal("abc", "10.00")).toBe(false);
  });
});

describe("investment screens", () => {
  it("leaves archived accounts out of today's net worth and of its series", () => {
    const { state } = withAsset();
    const accounts = [
      {
        id: account,
        nickname: "Conta sintética",
        type: "checking",
        archived: false,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        nickname: "Conta arquivada sintética",
        type: "checking",
        archived: true,
      },
    ] as never;
    const today = "2026-11-10";
    const balances = [
      { accountId: account, presentation: "100.01" },
      {
        accountId: "22222222-2222-4222-8222-222222222222",
        presentation: "900.00",
      },
    ];
    const screen = netWorthScreen({
      state,
      accounts,
      summaries: balances,
      cards: [],
      balancesByDate: new Map(
        netWorthDates(today).map((date) => [date, balances]),
      ),
      today,
    });
    expect(screen.view.result.cash).toBe("100.01");
    expect(screen.series.at(-1)).toMatchObject({ date: today });
    expect(netWorthDates(today)).toHaveLength(12);
    expect(investmentsHomePage(state, today).view.date).toBe(today);
  });
});

describe("card debt in net worth", () => {
  const card = {
    id: "33333333-3333-4333-8333-333333333333",
    closingDay: 28,
    dueDay: 8,
  } as Card;
  const charge = (id: string, date: string, amount: string, cycle: string) =>
    ({
      id,
      cardId: card.id,
      kind: "purchase",
      date,
      description: "Compra sintética",
      merchant: "",
      amount,
      installments: 1,
      installmentNumber: null,
      firstCycle: cycle,
      categoryId: null,
      refundOf: null,
    }) as unknown as Charge;
  const screenOn = (today: string, charges: Charge[]) =>
    netWorthScreen({
      state: empty(),
      accounts: [],
      summaries: [],
      cards: [{ invoices: invoicesOf(card, charges, [], today, []) }],
      balancesByDate: new Map(),
      today,
    });

  it("shows one net worth: today's figure is the last point of the series", () => {
    const { view, series } = screenOn("2026-12-22", [
      charge("a", "2026-12-05", "3312.63", "2026-12"),
      charge("b", "2026-11-10", "100.00", "2026-11"),
    ]);
    expect(view.cardDebt).toBe("3412.63");
    expect(view.result.total).toBe("-3412.63");
    expect(series.at(-1)!.total).toBe(view.result.total);
  });

  it("counts an open invoice only from the purchase date on", () => {
    const { series } = screenOn("2026-12-22", [
      charge("a", "2026-12-05", "50.00", "2026-12"),
      charge("b", "2026-11-29", "20.00", "2026-12"),
    ]);
    const on = (date: string) => series.find((p) => p.date === date)!.total;
    expect(on("2026-10-31")).toBe("0.00");
    expect(on("2026-11-30")).toBe("-20.00");
    expect(on("2026-12-22")).toBe("-70.00");
  });
});

describe("asset screen", () => {
  it("suggests up to three unlinked credits of the income's account within a week", () => {
    const { state, asset } = withAsset();
    state.assets[0]!.connectionReference = "synthetic-external-reference";
    const income = addIncome(
      state,
      {
        assetId: asset.id,
        kind: "dividend",
        status: "received",
        date: "2026-11-10",
        rightsDate: null,
        entryMode: "total",
        unitValue: null,
        total: "12.34",
        gross: false,
        eligibleQuantity: null,
        quantityBasis: null,
        accountId: account,
        note: "",
      } as never,
      context,
    );
    const credit = (id: string, date: string, accountId = account) => ({
      id,
      date,
      amount: "12.34",
      accountId,
    });
    const page = assetDetailPage(
      {
        state,
        accounts: [
          {
            id: account,
            nickname: "Corretora",
            type: "investment",
            institutionId: null,
            currency: "BRL",
            archived: false,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            nickname: "Corretora antiga",
            type: "investment",
            institutionId: null,
            currency: "BRL",
            archived: true,
          },
        ],
        credits: [
          credit("a", "2026-11-03"),
          credit("b", "2026-11-17"),
          credit("too-early", "2026-11-02"),
          credit(
            "other-account",
            "2026-11-10",
            "22222222-2222-4222-8222-222222222222",
          ),
          credit("c", "2026-11-10"),
          credit("d", "2026-11-11"),
        ],
        today: "2026-11-17",
      },
      asset.id,
    );
    expect(page.creditSuggestions[income.id]!.map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(page.brokers).toEqual([{ id: account, nickname: "Corretora" }]);
    expect(page.ineligible).toBeNull();
    expect(JSON.stringify(page)).not.toContain("synthetic-external-reference");
    expect(() =>
      assetDetailPage(
        { state, accounts: [], credits: [], today: "2026-11-17" },
        "33333333-3333-4333-8333-333333333333",
      ),
    ).toThrow(expect.objectContaining({ code: "notFound" }));
  });
});

describe("net worth shares", () => {
  it("splits what is owned and sizes the debt against it, not as one more part", () => {
    expect(
      positionShares({
        cash: "50.00",
        investments: "30.00",
        otherAssets: "20.00",
        liabilities: "25.00",
      }),
    ).toEqual({ cash: 50, investments: 30, goods: 20, debts: 25 });
  });
});

describe("what an account holds", () => {
  const summary = (accountId: string, over = {}) => ({
    accountId,
    status: "calculated" as const,
    reference: null,
    balance: "10.00",
    presentation: "10.00",
    currency: "BRL" as const,
    movementsCounted: 1,
    movementsBeforeReference: 2,
    pendingCount: 0,
    pendingAmount: "0.00",
    latestMovement: null,
    aheadCount: 0,
    aheadAmount: "0.00",
    ...over,
  });
  const accounts = [
    { id: "broker", type: "investment" as const },
    { id: "bank", type: "checking" as const },
  ];
  const held = new Map([
    ["broker", { count: 2, value: "300.00", partial: true }],
    ["bank", { count: 1, value: "50.00", partial: false }],
  ]);
  it("is the balance of an investment account, and of no other", () => {
    expect(
      withPositions([summary("broker"), summary("bank")], accounts, held),
    ).toEqual([
      summary("broker", {
        balance: "300.00",
        presentation: "300.00",
        positions: held.get("broker"),
        movementsCounted: 3,
        movementsBeforeReference: 0,
      }),
      summary("bank"),
    ]);
  });
  it("replaces nothing without a price or in another currency", () => {
    const unpriced = { count: 1, value: null, partial: true };
    expect(
      withPositions(
        [summary("broker")],
        accounts,
        new Map([["broker", unpriced]]),
      )[0],
    ).toMatchObject({ balance: "10.00", positions: unpriced });
    const foreign = summary("broker", { currency: "USD" });
    expect(withPositions([foreign], accounts, held)[0]).toEqual(foreign);
  });
});

describe("change of a window of closes", () => {
  const closes = (...values: string[]) => values.map((close) => ({ close }));
  it.each([
    [["10", "8", "11"], "up", "10.00"],
    [["10", "14", "9.5"], "down", "-5.00"],
    [["10", "12", "10.00"], "flat", "0.00"],
    // Too small for two places, but not still.
    [["100", "100.0001"], "up", "0.00"],
  ])("%j is %s", (values, trend, percent) => {
    expect(windowChange(closes(...values))).toEqual({ trend, percent });
  });
  it("has nothing to compare below two closes, nor a percentage of zero", () => {
    expect(windowChange([])).toBeNull();
    expect(windowChange(closes("10"))).toBeNull();
    expect(windowChange(closes("0", "1"))).toEqual({
      trend: "up",
      percent: null,
    });
  });
});

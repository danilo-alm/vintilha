import { portfolioView } from "@/modules/investments/read-models/investments";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Cards, type CardsState } from "@/modules/cards/application/cards";
import {
  Balances,
  type BalanceRepository,
} from "@/modules/balances/application/balances";
import {
  toBalanceReference,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import {
  Investments,
  type InvestmentsRepository,
  type InvestmentsState,
} from "@/modules/investments/application/investments";
import {
  assetDetailsOfKind,
  assetKindOf,
  assetKinds,
  holdings,
  incomeDefaults,
  incomeView,
  normalizeAssetClass,
  netWorth,
  type Asset,
  type Declaration,
  type IncomeDetails,
  type Quote,
} from "@/modules/investments/domain/portfolio";
import { MemoryState, memoryRepository } from "./memory-state";

const asset: Asset = {
  id: "a1",
  version: 1,
  archived: false,
  name: "Fundo Inventado",
  ticker: "FICT11",
  assetClass: "fii",
  listed: true,
  currency: "BRL",
};
const declaration = (over: Partial<Declaration> = {}): Declaration => ({
  id: randomUUID(),
  version: 1,
  accountId: "acc",
  assetId: "a1",
  effectiveDate: "2026-10-01",
  quantity: "100",
  costTotal: null,
  cause: "initial",
  note: "",
  registeredAt: "2026-11-01T00:00:00Z",
  history: [],
  ...over,
});
const quote = (date: string, price: string): Quote => ({
  id: randomUUID(),
  version: 1,
  assetId: "a1",
  date,
  price,
  nature: "manual",
  source: "teste",
});

describe("portfolio arithmetic", () => {
  it("values declared quantities with the documented synthetic examples", () => {
    const first = declaration();
    const list = holdings(
      [asset],
      [first],
      [quote("2026-10-01", "10"), quote("2026-11-02", "11")],
      "2026-11-02",
    );
    expect(list[0]).toMatchObject({
      quantity: "100",
      value: "1100.00",
      priceChange: "1",
      knownCost: null,
      unrealized: null,
    });
    // 120 units at 11 are 1320; the 220 difference is quantity valued at the price, not a gain.
    const second = declaration({
      effectiveDate: "2026-11-02",
      quantity: "120",
    });
    const after = holdings(
      [asset],
      [first, second],
      [quote("2026-10-01", "10"), quote("2026-11-02", "11")],
      "2026-11-02",
    );
    expect(after[0]).toMatchObject({ quantity: "120", value: "1320.00" });
    // Cost 20 average × 10 units = 200; price 25 gives 250 and +50 on known cost.
    const costed = holdings(
      [asset],
      [declaration({ quantity: "10", costTotal: "200.00" })],
      [quote("2026-10-01", "25")],
      "2026-11-02",
    );
    expect(costed[0]).toMatchObject({
      value: "250.00",
      knownCost: "200.00",
      averagePrice: "20.00",
      unrealized: "50.00",
    });
    // Accounts share one average; an unknown cost in any of them leaves it unknown.
    const other = { id: "d-other", accountId: "other-account" };
    const averageOf = (costTotal: string | null) =>
      holdings(
        [asset],
        [
          declaration({ quantity: "10", costTotal: "200.00" }),
          declaration({ ...other, quantity: "5", costTotal }),
        ],
        [],
        "2026-11-02",
      )[0]!.averagePrice;
    expect(averageOf("130.00")).toBe("22.00");
    expect(averageOf(null)).toBeNull();
  });
  it("starts a new income like the latest one, else as the class usually pays", () => {
    const income = (date: string, over = {}) => ({
      date,
      kind: "dividend" as const,
      gross: true,
      accountId: null,
      ...over,
    });
    expect(
      incomeDefaults({ assetClass: "fii" }, [
        income("2026-11-10", { kind: "yield", gross: false, accountId: "a1" }),
        income("2026-10-10"),
      ]),
    ).toEqual({ kind: "yield", gross: false, accountId: "a1" });
    expect(incomeDefaults({ assetClass: "fii" }, []).kind).toBe("yield");
    expect(incomeDefaults({ assetClass: "stock" }, []).kind).toBe("dividend");
  });
  it("never values a missing quote as zero and keeps the last dated quote", () => {
    expect(
      holdings([asset], [declaration()], [], "2026-11-02")[0],
    ).toMatchObject({ price: null, value: null });
    const stale = holdings(
      [asset],
      [declaration()],
      [quote("2026-10-01", "10")],
      "2026-11-20",
    )[0]!;
    expect(stale).toMatchObject({ value: "1000.00", priceStale: true });
    // Closed position (quantity zero) disappears; a future declaration is not applied early.
    expect(
      holdings([asset], [declaration({ quantity: "0" })], [], "2026-11-02"),
    ).toEqual([]);
    expect(
      holdings(
        [asset],
        [declaration({ effectiveDate: "2026-12-01" })],
        [],
        "2026-11-02",
      ),
    ).toEqual([]);
  });
  it("counts the same asset in two accounts once in the total and requires all costs for a result", () => {
    const list = holdings(
      [asset],
      [
        declaration({ accountId: "x", quantity: "10", costTotal: "100.00" }),
        declaration({ accountId: "y", quantity: "5", costTotal: null }),
      ],
      [quote("2026-10-01", "12")],
      "2026-11-02",
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      quantity: "15",
      value: "180.00",
      knownCost: null,
      unrealized: null,
    });
  });
});

const income = (over: Partial<IncomeDetails> = {}): IncomeDetails => ({
  assetId: "a1",
  kind: "dividend",
  status: "received",
  date: "2026-11-10",
  rightsDate: null,
  entryMode: "total",
  unitValue: null,
  total: "80.00",
  gross: true,
  eligibleQuantity: "100",
  quantityBasis: "declared",
  accountId: null,
  note: "",
  ...over,
});
describe("income events", () => {
  it("derives the unit from the total and the total from the unit using the eligible quantity", () => {
    expect(incomeView(income())).toMatchObject({
      unitValue: "0.8",
      total: "80.00",
    });
    expect(
      incomeView(
        income({ entryMode: "per-unit", unitValue: "0.8", total: null }),
      ),
    ).toMatchObject({ total: "80.00", totalExact: "80" });
  });
  it("keeps the typed total when the unit is a repeating decimal", () => {
    const view = incomeView(income({ total: "1.00", eligibleQuantity: "3" }));
    expect(view.total).toBe("1.00");
    expect(view.unitValue).toBe("0.33333333");
  });
  it("leaves the other figure unavailable without a base and never divides by zero", () => {
    expect(
      incomeView(income({ eligibleQuantity: null, quantityBasis: null })),
    ).toMatchObject({ unitValue: null, total: "80.00" });
    expect(incomeView(income({ eligibleQuantity: "0" }))).toMatchObject({
      unitValue: null,
    });
    expect(
      incomeView(
        income({
          entryMode: "per-unit",
          unitValue: "0.8",
          total: null,
          eligibleQuantity: null,
          quantityBasis: null,
        }),
      ),
    ).toMatchObject({ total: null });
  });
  it("flags incompatible typed unit and total instead of overwriting one", () => {
    expect(
      incomeView(income({ unitValue: "0.8", total: "81.00" })).needsReview,
    ).toBe(true);
    expect(
      incomeView(income({ unitValue: "0.8", total: "80.00" })).needsReview,
    ).toBe(false);
  });
});

describe("net worth", () => {
  it("counts each value once: positions replace the account balance, cards and debts are liabilities", () => {
    const list = holdings(
      [asset],
      [declaration({ accountId: "broker" })],
      [quote("2026-10-01", "10")],
      "2026-11-02",
    );
    const result = netWorth({
      accounts: [
        { id: "cash", name: "Conta", type: "checking", balance: "500.00" },
        {
          id: "broker",
          name: "Corretora",
          type: "investment",
          balance: "9999.00",
        },
        {
          id: "loan",
          name: "Empréstimo",
          type: "liability",
          balance: "-300.00",
        },
        { id: "nobal", name: "Sem saldo", type: "savings", balance: null },
      ],
      holdings: list,
      accountsWithPositions: new Set(["broker"]),
      items: [
        {
          id: "i1",
          version: 1,
          archived: false,
          side: "asset",
          kind: "vehicle",
          name: "Carro",
          value: "20000.00",
          valueDate: "2026-10-01",
          principal: null,
          note: "",
          history: [],
        },
        {
          id: "i2",
          version: 1,
          archived: false,
          side: "liability",
          kind: "financing",
          name: "Financiamento",
          value: "5000.00",
          valueDate: "2026-10-01",
          principal: "9000.00",
          note: "",
          history: [],
        },
        {
          id: "i3",
          version: 1,
          archived: true,
          side: "asset",
          kind: "property",
          name: "Arquivado",
          value: "1.00",
          valueDate: "2026-10-01",
          principal: null,
          note: "",
          history: [],
        },
      ],
      cardDebt: "120.00",
    });
    expect(result).toMatchObject({
      cash: "500.00",
      investments: "1000.00",
      otherAssets: "20000.00",
      liabilities: "5420.00",
      total: "16080.00",
      overlaps: ["broker"],
    });
    expect(result.limitations).toEqual(["noReference"]);
  });
});

async function setup() {
  const workspace = new SyntheticWorkspace();
  const session = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-10T12:00:00.000Z",
  });
  const cardState = new MemoryState<CardsState>({
    cards: [],
    charges: [],
    obligations: [],
  });
  const cards = new Cards(
    workspace,
    memoryRepository(cardState, workspace),
    workspace,
    workspace,
    {
      id: randomUUID,
      now: () => "2026-11-10T12:00:00.000Z",
      today: () => "2026-11-10",
    },
  );
  const balanceState = new MemoryState<BalancesState>({ references: [] });
  const repo: BalanceRepository = {
    list: async () =>
      (await balanceState.read()).references.map(toBalanceReference),
    change: (c, f) => balanceState.change(c, f),
  };
  const balances = new Balances(
    workspace,
    repo,
    workspace,
    workspace,
    () => "2026-11-10T12:00:00.000Z",
  );
  const state = new MemoryState<InvestmentsState>(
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
    memoryRepository(state, workspace),
    workspace,
    workspace,
    balances,
    cards,
    {
      id: randomUUID,
      today: () => "2026-11-10",
      now: () => "2026-11-10T12:00:00.000Z",
    },
  );
  const broker = await accounts.create(session, {
    nickname: "Corretora Sintética",
    institutionId: null,
    type: "investment",
    currency: "BRL",
    favorite: false,
  });
  const checking = await accounts.create(session, {
    nickname: "Conta",
    institutionId: null,
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  return {
    workspace,
    session,
    ledger,
    investments,
    balances,
    broker,
    checking,
    memory: state,
  };
}
const assetInput = {
  name: "Fundo Inventado",
  ticker: "fict11",
  assetClass: "fii",
  listed: true,
  currency: "BRL",
};

describe("investments use cases", () => {
  it("keeps both page projections in the authorized tenant", async () => {
    const access = new SyntheticWorkspace();
    const sessionA = access.start().token;
    const sessionB = access.start().token;
    const tenantA = (await access.authorize(sessionA, "investments:read"))
      .tenantId;
    const empty = (): InvestmentsState => ({
      assets: [],
      declarations: [],
      quotes: [],
      incomes: [],
      items: [],
      operations: [],
      events: [],
    });
    const states = new Map<string, InvestmentsState>([
      [
        tenantA,
        {
          ...empty(),
          assets: [{ ...asset, id: randomUUID(), name: "Ativo somente A" }],
          items: [
            {
              id: randomUUID(),
              version: 1,
              archived: false,
              side: "asset",
              kind: "vehicle",
              name: "Veículo somente A",
              value: "9000.00",
              valueDate: "2026-11-01",
              principal: null,
              note: "",
              history: [],
            },
          ],
        },
      ],
    ]);
    const repository: InvestmentsRepository = {
      read: async (context) =>
        structuredClone(states.get(context.tenantId) ?? empty()),
      change: async () => {
        throw new Error("not used");
      },
      changeWithLedger: async () => {
        throw new Error("not used");
      },
    };
    const investments = new Investments(
      access,
      repository,
      access,
      access,
      { summaries: async () => [], balancesOn: async () => new Map() } as never,
      { allInvoices: async () => ({ cards: [] }) } as never,
      {
        id: randomUUID,
        today: () => "2026-11-10",
        now: () => "2026-11-10T12:00:00.000Z",
      },
    );
    expect((await investments.home(sessionA)).view.assets[0]?.name).toBe(
      "Ativo somente A",
    );
    expect((await investments.home(sessionB)).view.assets).toEqual([]);
    expect((await investments.netWorthPage(sessionA)).view.items[0]?.name).toBe(
      "Veículo somente A",
    );
    expect((await investments.netWorthPage(sessionB)).view.items).toEqual([]);
  });

  it("returns only portfolio and net worth fields used by their private screens", async () => {
    const { session, investments } = await setup();
    const savedAsset = await investments.createAsset(session, assetInput);
    const savedItem = await investments.createItem(session, {
      side: "asset",
      kind: "vehicle",
      name: "Veículo sintético",
      value: "15000.00",
      valueDate: "2026-11-01",
      principal: null,
      note: "Nota sintética",
    });
    await investments.changeItem(session, savedItem.id, {
      action: "edit",
      version: savedItem.version,
      details: {
        side: "asset",
        kind: "vehicle",
        name: "Veículo sintético",
        value: "14000.00",
        valueDate: "2026-11-10",
        principal: null,
        note: "Nota sintética",
      },
    });

    const home = await investments.home(session);
    expect(home.view.assets).toEqual([
      {
        id: savedAsset.id,
        name: "Fundo Inventado",
        ticker: "FICT11",
        assetClass: "fii",
        archived: false,
      },
    ]);
    expect(home.view.performance).toHaveProperty("firstFlowDate");
    expect(home.view).not.toHaveProperty("withoutPrice");
    expect(home.view.performance).not.toHaveProperty("flows");
    expect(home.series).toHaveLength(12);

    const worth = await investments.netWorthPage(session);
    expect(worth.view.items).toHaveLength(1);
    expect(worth.view.items[0]).not.toHaveProperty("history");
    expect(worth.view.result).not.toHaveProperty("overlaps");
    expect(worth.series).toHaveLength(12);
    await expect(investments.home(undefined)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(investments.netWorthPage(undefined)).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });
  it("declares positions by effective date, keeps revisions and creates no operation for an unchanged quantity", async () => {
    const { session, investments, broker, checking } = await setup();
    const created = await investments.createAsset(session, assetInput);
    expect(created.ticker).toBe("FICT11");
    await expect(
      investments.createAsset(session, assetInput),
    ).rejects.toMatchObject({ code: "conflict" });
    const base = {
      accountId: broker.id,
      assetId: created.id,
      effectiveDate: "2026-10-01",
      quantity: "100",
      costTotal: null,
      cause: "initial",
      note: "",
    };
    const first = await investments.declare(session, base);
    expect(first.unchanged).toBe(false);
    await expect(investments.declare(session, base)).rejects.toMatchObject({
      code: "conflict",
    });
    // Same quantity on another day: no new operation.
    expect(
      (
        await investments.declare(session, {
          ...base,
          effectiveDate: "2026-10-20",
        })
      ).unchanged,
    ).toBe(true);
    await investments.declare(session, {
      ...base,
      effectiveDate: "2026-11-02",
      quantity: "120",
      cause: "buy",
    });
    await expect(
      investments.declare(session, { ...base, accountId: checking.id }),
    ).rejects.toMatchObject({ code: "invalid" });
    const detail = await investments.asset(session, created.id);
    expect(
      detail.declarations.map((d) => [
        d.effectiveDate,
        d.quantity,
        d.difference,
      ]),
    ).toEqual([
      ["2026-11-02", "120", "20"],
      ["2026-10-01", "100", null],
    ]);
    const revised = await investments.reviseDeclaration(
      session,
      first.declaration.id,
      {
        version: first.declaration.version,
        details: { ...base, quantity: "90" },
      },
    );
    expect(revised.history).toHaveLength(1);
    expect(revised.history[0]!.quantity).toBe("100");
    await expect(
      investments.reviseDeclaration(session, first.declaration.id, {
        version: first.declaration.version,
        details: { ...base, quantity: "80" },
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
  it("never lets a typed quote claim to be a delayed market price", async () => {
    const { session, investments } = await setup();
    const a = await investments.createAsset(session, assetInput);
    const typed = {
      assetId: a.id,
      date: "2026-11-09",
      price: "12.5",
      source: "",
    };
    await expect(
      investments.addQuote(session, { ...typed, nature: "delayed" }),
    ).rejects.toMatchObject({ code: "invalid" });
    const quote = await investments.addQuote(session, {
      ...typed,
      nature: "manual",
    });
    await expect(
      investments.reviseQuote(session, quote.id, {
        version: quote.version,
        details: { ...typed, nature: "delayed" },
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("keeps a recorded delayed quote's nature only while its day and price stay", async () => {
    const { session, investments, memory } = await setup();
    const a = await investments.createAsset(session, assetInput);
    const recorded = {
      assetId: a.id,
      date: "2026-11-09",
      price: "12.5",
      nature: "delayed" as const,
      source: "brapi",
    };
    // As the market recording writes it: the only path that assigns "delayed".
    await memory.change({} as never, (state) => {
      state.quotes.push({ ...recorded, id: "q-market", version: 1 });
    });
    const renamed = await investments.reviseQuote(session, "q-market", {
      version: 1,
      details: { ...recorded, price: "12.50", source: "brapi" },
    });
    expect(renamed.nature).toBe("delayed");
    await expect(
      investments.reviseQuote(session, "q-market", {
        version: renamed.version,
        details: { ...recorded, price: "13" },
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      investments.reviseQuote(session, "q-market", {
        version: renamed.version,
        details: { ...recorded, price: "13", nature: "manual" },
      }),
    ).resolves.toMatchObject({ price: "13", nature: "manual" });
  });
  it("builds the portfolio from quotes and reports partial coverage honestly", async () => {
    const { session, investments, broker } = await setup();
    const a = await investments.createAsset(session, assetInput);
    const b = await investments.createAsset(session, {
      ...assetInput,
      name: "Sem preço",
      ticker: "SEMP3",
      assetClass: "stock",
    });
    for (const id of [a.id, b.id])
      await investments.declare(session, {
        accountId: broker.id,
        assetId: id,
        effectiveDate: "2026-10-01",
        quantity: "10",
        costTotal: "100.00",
        cause: "initial",
        note: "",
      });
    await investments.addQuote(session, {
      assetId: a.id,
      date: "2026-11-09",
      price: "12.5",
      nature: "close",
      source: "manual",
    });
    await expect(
      investments.addQuote(session, {
        assetId: a.id,
        date: "2026-11-09",
        price: "13",
        nature: "close",
        source: "manual",
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    const view = await investments.portfolio(session);
    expect(view.total).toBe("125.00");
    expect(view.partial).toBe(true);
    expect(view.withoutPrice).toEqual([b.id]);
    expect(view.unrealized).toBeNull();
  });
  it("records incomes tied to the eligible quantity and links each ledger credit once", async () => {
    const { session, investments, ledger, broker } = await setup();
    const a = await investments.createAsset(session, assetInput);
    await investments.declare(session, {
      accountId: broker.id,
      assetId: a.id,
      effectiveDate: "2026-10-01",
      quantity: "100",
      costTotal: null,
      cause: "initial",
      note: "",
    });
    await investments.declare(session, {
      accountId: broker.id,
      assetId: a.id,
      effectiveDate: "2026-11-05",
      quantity: "120",
      costTotal: null,
      cause: "buy",
      note: "",
    });
    const income = await investments.addIncome(session, {
      assetId: a.id,
      kind: "dividend",
      status: "expected",
      date: "2026-11-10",
      rightsDate: "2026-10-30",
      entryMode: "total",
      unitValue: null,
      total: "80.00",
      gross: true,
      eligibleQuantity: "100",
      quantityBasis: "declared",
      accountId: broker.id,
      note: "",
    });
    const detail = await investments.asset(session, a.id);
    expect(detail.incomes[0]).toMatchObject({
      positionOnRightsDate: "100",
      view: { unitValue: "0.8", total: "80.00" },
    });
    const credit = await ledger.create(session, {
      requestId: randomUUID(),
      details: {
        kind: "income",
        amount: "80.00",
        currency: "BRL",
        accountId: broker.id,
        destinationAccountId: null,
        date: "2026-11-10",
        destinationDate: null,
        description: "Rendimento",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    });
    const linked = await investments.changeIncome(session, income.id, {
      action: "link",
      version: income.version,
      entryId: credit.id,
    });
    expect(linked).toMatchObject({
      status: "received",
      ledgerEntryId: credit.id,
    });
    const other = await investments.addIncome(session, {
      assetId: a.id,
      kind: "yield",
      status: "expected",
      date: "2026-11-11",
      rightsDate: null,
      entryMode: "per-unit",
      unitValue: "0.1",
      total: null,
      gross: true,
      eligibleQuantity: null,
      quantityBasis: null,
      accountId: null,
      note: "",
    });
    await expect(
      investments.changeIncome(session, other.id, {
        action: "link",
        version: other.version,
        entryId: credit.id,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    // The income event is not a new ledger credit: the ledger still has only the one entry.
    expect((await ledger.query(session, {})).entries).toHaveLength(1);
    await expect(
      investments.addIncome(session, {
        assetId: a.id,
        kind: "dividend",
        status: "received",
        date: "2026-11-10",
        rightsDate: null,
        entryMode: "total",
        unitValue: null,
        total: "80.00",
        gross: true,
        eligibleQuantity: "100",
        quantityBasis: null,
        accountId: null,
        note: "",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("assembles net worth without double counting and keeps valuation history", async () => {
    const { session, investments, balances, broker, checking } = await setup();
    await balances.setReference(session, checking.id, {
      version: null,
      date: "2026-11-01",
      amount: "1000.00",
      note: "",
    });
    await balances.setReference(session, broker.id, {
      version: null,
      date: "2026-11-01",
      amount: "5000.00",
      note: "",
    });
    const a = await investments.createAsset(session, assetInput);
    await investments.declare(session, {
      accountId: broker.id,
      assetId: a.id,
      effectiveDate: "2026-10-01",
      quantity: "10",
      costTotal: null,
      cause: "initial",
      note: "",
    });
    await investments.addQuote(session, {
      assetId: a.id,
      date: "2026-11-09",
      price: "20",
      nature: "close",
      source: "manual",
    });
    const car = await investments.createItem(session, {
      side: "asset",
      kind: "vehicle",
      name: "Carro",
      value: "20000",
      valueDate: "2026-10-01",
      principal: null,
      note: "",
    });
    await investments.createItem(session, {
      side: "liability",
      kind: "financing",
      name: "Financiamento",
      value: "8000",
      valueDate: "2026-10-01",
      principal: "12000",
      note: "",
    });
    const revised = await investments.changeItem(session, car.id, {
      action: "edit",
      version: car.version,
      details: {
        side: "asset",
        kind: "vehicle",
        name: "Carro",
        value: "19000",
        valueDate: "2026-11-01",
        principal: null,
        note: "",
      },
    });
    expect(revised.history).toEqual([
      {
        date: "2026-10-01",
        value: "20000.00",
        recordedAt: "2026-11-10T12:00:00.000Z",
      },
    ]);
    await expect(
      investments.createItem(session, {
        side: "asset",
        kind: "loan",
        name: "x",
        value: "1",
        valueDate: "2026-10-01",
        principal: null,
        note: "",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    const view = await investments.netWorth(session);
    // 1000 cash + 200 positions (not the 5000 balance) + 19000 vehicle - 8000 debt.
    expect(view.result).toMatchObject({
      cash: "1000.00",
      investments: "200.00",
      otherAssets: "19000.00",
      liabilities: "8000.00",
      total: "12200.00",
      overlaps: [broker.id],
    });
  });
});

describe("asset kinds", () => {
  it("reads legacy ON and PN shares as one stock class", () => {
    expect(normalizeAssetClass("stock-on")).toBe("stock");
    expect(normalizeAssetClass("stock-pn")).toBe("stock");
    expect(normalizeAssetClass("fii")).toBe("fii");
    expect(normalizeAssetClass("unknown")).toBe("other");
  });
  it.each([
    ["stock", { assetClass: "stock", listed: true }],
    ["fund-listed", { assetClass: "fund", listed: true }],
    ["fund-unlisted", { assetClass: "fund", listed: false }],
    ["crypto", { assetClass: "crypto", listed: false }],
    ["other-listed", { assetClass: "other", listed: true }],
    ["other", { assetClass: "other", listed: false }],
  ] as const)("maps %s to class and listing", (kind, details) => {
    expect(assetDetailsOfKind(kind)).toEqual(details);
  });
  it("round-trips every kind", () => {
    for (const kind of assetKinds)
      expect(assetKindOf(assetDetailsOfKind(kind))).toBe(kind);
    expect(assetKindOf({ assetClass: "other", listed: true })).toBe(
      "other-listed",
    );
  });
});

describe("connected investment applications", () => {
  it("registers an exact dated position once and preserves a manual declaration", async () => {
    const { investments, session, broker } = await setup();
    const asset = await investments.createAsset(
      session,
      assetInput,
      "synthetic-investment",
    );
    expect(
      (
        await investments.createAsset(
          session,
          assetInput,
          "synthetic-investment",
        )
      ).id,
    ).toBe(asset.id);
    const details = {
      assetId: asset.id,
      accountId: broker.id,
      effectiveDate: "2026-11-01",
      quantity: "10.12345678",
      costTotal: null,
      cause: "unspecified",
      note: "",
    };
    expect(
      await investments.importConnectedPosition(
        session,
        details,
        "synthetic-position:2026-11-01",
      ),
    ).toBe("created");
    expect(
      await investments.importConnectedPosition(
        session,
        details,
        "synthetic-position:2026-11-01",
      ),
    ).toBe("duplicates");
    expect(
      await investments.importConnectedPosition(
        session,
        { ...details, quantity: "11" },
        "synthetic-position:2026-11-01",
      ),
    ).toBe("updated");
    // The same quantity on another day adds nothing.
    expect(
      await investments.importConnectedPosition(
        session,
        { ...details, quantity: "11", effectiveDate: "2026-11-02" },
        "synthetic-position:2026-11-02",
      ),
    ).toBe("duplicates");
    const quote = { assetId: asset.id, date: "2026-11-01", price: "12.5" };
    expect(await investments.importConnectedQuote(session, quote)).toBe(
      "created",
    );
    expect(
      await investments.importConnectedQuote(session, {
        ...quote,
        price: "13",
      }),
    ).toBe("updated");
    expect(
      await investments.importConnectedPosition(
        session,
        details,
        "different-source",
      ),
    ).toBe("review");
  });
  describe("the money of a trade", () => {
    const trade = (
      assetId: string,
      accountId: string,
      cashAccountId: string | null,
      rest: object = {},
    ) => ({
      assetId,
      accountId,
      type: "buy",
      date: "2026-11-05",
      quantity: "10",
      unitPrice: "20",
      costs: "1.50",
      note: "",
      recordQuote: true,
      cashAccountId,
      ...rest,
    });
    it("moves it between the account and the broker without changing what the person owns", async () => {
      const { session, investments, balances, ledger, broker, checking } =
        await setup();
      await balances.setReference(session, checking.id, {
        version: null,
        date: "2026-11-01",
        amount: "1000.00",
        note: "",
      });
      const asset = await investments.createAsset(session, assetInput);
      const bought = await investments.addOperation(
        session,
        trade(asset.id, broker.id, checking.id),
      );
      const [entry] = (await ledger.query(session)).entries;
      expect(entry).toMatchObject({
        id: bought.cashEntryId,
        kind: "transfer",
        amount: "201.50",
        accountId: checking.id,
        destinationAccountId: broker.id,
        date: "2026-11-05",
        description: "Compra de FICT11",
      });
      // R$ 1.000,00 before; the costs are the only thing that is gone.
      expect((await investments.netWorth(session)).result).toMatchObject({
        cash: "798.50",
        investments: "200.00",
        total: "998.50",
      });
      const sold = await investments.addOperation(
        session,
        trade(asset.id, broker.id, checking.id, {
          type: "sell",
          quantity: "5",
          recordQuote: false,
        }),
      );
      expect(
        (await ledger.query(session)).entries.find(
          ({ id }) => id === sold.cashEntryId,
        ),
      ).toMatchObject({
        amount: "98.50",
        accountId: broker.id,
        destinationAccountId: checking.id,
      });
    });
    it("leaves every account as it is when the person says so", async () => {
      const { session, investments, ledger, broker } = await setup();
      const asset = await investments.createAsset(session, assetInput);
      const operation = await investments.addOperation(
        session,
        trade(asset.id, broker.id, null),
      );
      expect(operation.cashEntryId).toBeUndefined();
      expect((await ledger.query(session)).entries).toEqual([]);
    });
    it("records neither the trade nor the transfer when one of them is refused", async () => {
      const { session, investments, ledger, broker, checking } = await setup();
      const asset = await investments.createAsset(session, assetInput);
      await expect(
        investments.addOperation(
          session,
          trade(asset.id, broker.id, checking.id, { type: "sell" }),
        ),
      ).rejects.toMatchObject({ code: "invalid" });
      await expect(
        investments.addOperation(
          session,
          trade(asset.id, broker.id, broker.id),
        ),
      ).rejects.toMatchObject({ code: "invalid" });
      await expect(
        investments.addOperation(
          session,
          trade(asset.id, broker.id, randomUUID()),
        ),
      ).rejects.toMatchObject({ code: "notFound" });
      expect(await investments.operations(session)).toEqual([]);
      expect((await ledger.query(session)).entries).toEqual([]);
    });
  });
  it("imports known operations once, does not invent unknown costs and cannot resurrect a deletion", async () => {
    const { investments, session, broker } = await setup();
    const asset = await investments.createAsset(session, assetInput);
    const details = {
      assetId: asset.id,
      accountId: broker.id,
      type: "buy",
      date: "2026-10-01",
      quantity: "10.12345678",
      unitPrice: "100.123456",
      costs: "0.00",
      note: "",
      recordQuote: false,
    };
    expect(
      await investments.importConnectedOperation(
        session,
        details,
        "synthetic-operation",
      ),
    ).toBe("created");
    expect(
      await investments.importConnectedOperation(
        session,
        details,
        "synthetic-operation",
      ),
    ).toBe("duplicates");
    await expect(
      investments.importConnectedOperation(
        session,
        { ...details, costs: null },
        "unknown-costs",
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    const operation = (await investments.operations(session))[0]!;
    await investments.removeOperation(session, operation.id);
    expect(
      await investments.importConnectedOperation(
        session,
        details,
        "synthetic-operation",
      ),
    ).toBe("review");
    expect(await investments.operations(session)).toHaveLength(0);
  });
});

describe("total result", () => {
  const state = (costTotal: string | null) =>
    ({
      assets: [asset],
      declarations: [declaration({ quantity: "10", costTotal })],
      quotes: [quote("2026-10-01", "25")],
      incomes: [
        {
          ...income({ date: "2025-12-10", total: "7.00" }),
          id: "i1",
          version: 1,
        },
        {
          ...income({ date: "2026-10-10", total: "3.50" }),
          id: "i2",
          version: 1,
        },
      ],
      operations: [],
      events: [],
      items: [],
    }) as unknown as Parameters<typeof portfolioView>[0];
  it("adds appreciation, sales and the income of every year", () => {
    const view = portfolioView(state("200.00"), "2026-11-02");
    expect(view.incomeReceived).toBe("3.50");
    expect(view.totalResult).toBe("60.50");
  });
  it("is unknown, not partial, while a cost is missing", () => {
    expect(portfolioView(state(null), "2026-11-02").totalResult).toBeNull();
  });
});

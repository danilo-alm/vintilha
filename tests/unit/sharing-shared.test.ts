import { describe, expect, it } from "vitest";
import {
  closingDrift,
  closingView,
  reportDetailPage,
} from "@/modules/reports/read-models/closings";
import {
  createObligation,
  createSplit,
  reimbursementDetails,
  removeShared,
  settle,
  type SharingState,
} from "@/modules/sharing/commands/sharing";
import { me } from "@/modules/sharing/domain/sharing";
import {
  balanceSides,
  sharingDetailPage,
  linkableExpenseLimit,
  sharingOverview,
  sharingPage,
  splitRemaining,
} from "@/modules/sharing/read-models/sharing";
import { emptyLedgerState } from "@/modules/transactions/domain/ledger";

const tenantId = "11111111-1111-4111-8111-111111111111";
const account = "22222222-2222-4222-8222-222222222222";
let counter = 0;
const context = {
  now: "2026-11-12T10:00:00.000Z",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const empty = (): SharingState => ({ expenses: [], obligations: [] });
const split = (state: SharingState, total = "100.00") =>
  createSplit(state, {
    requestId: context.newId(),
    entryId: null,
    description: "Jantar sintético",
    date: "2026-11-01",
    total,
    method: "equal",
    paidBy: me,
    participants: [
      { person: me, value: null },
      { person: "Pessoa A", value: null },
      { person: "Pessoa B", value: null },
    ],
  });

describe("sharing commands", () => {
  it("splits equally to the cent and refuses a split without the owner", () => {
    const state = empty();
    const expense = split(state);
    const shares = Object.values(expense.shares);
    expect(shares.sort()).toEqual(["33.33", "33.33", "33.34"]);
    expect(() =>
      createSplit(state, {
        requestId: context.newId(),
        entryId: null,
        description: "Sem mim",
        date: "2026-11-01",
        total: "10.00",
        method: "equal",
        paidBy: "Pessoa A",
        participants: [
          { person: "Pessoa A", value: null },
          { person: "Pessoa B", value: null },
        ],
      }),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
  });

  it("settles no more than is open, with the cash movement in the same unit", () => {
    const state = empty();
    const ledger = structuredClone(emptyLedgerState());
    const expense = split(state);
    const open = expense.shares["Pessoa A"]!;
    const body = (amount: string) => ({
      requestId: context.newId(),
      person: "Pessoa A",
      amount,
      accountId: account,
      date: "2026-11-02",
    });
    const over = body("33.35");
    expect(() =>
      settle(
        state,
        ledger,
        {
          id: expense.id,
          body: over,
          tenantId,
          details: reimbursementDetails(expense, over),
        },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
    const exact = body(open);
    const payment = settle(
      state,
      ledger,
      {
        id: expense.id,
        body: exact,
        tenantId,
        details: reimbursementDetails(expense, exact),
      },
      context,
    );
    expect(ledger.entries).toEqual([
      expect.objectContaining({
        id: payment.entryId,
        kind: "reimbursement",
        direction: "in",
        amount: open,
      }),
    ]);
    // The same request again returns the same settlement, without a second movement.
    expect(
      settle(
        state,
        ledger,
        {
          id: expense.id,
          body: exact,
          tenantId,
          details: reimbursementDetails(expense, exact),
        },
        context,
      ),
    ).toEqual(payment);
    expect(ledger.entries).toHaveLength(1);
    expect(() => removeShared(state, { id: expense.id })).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
  });

  it("keeps a direct debt once per request and refuses a different one under it", () => {
    const state = empty();
    const input = {
      requestId: context.newId(),
      debtor: me,
      creditor: "Pessoa A",
      amount: "10.00",
      date: "2026-11-01",
      description: "Empréstimo sintético",
    };
    const first = createObligation(state, input);
    expect(createObligation(state, input)).toBe(first);
    expect(() =>
      createObligation(state, { ...input, amount: "10.01" }),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
  });
});

describe("sharing and closing read models", () => {
  it("shows who owes whom and the size of each side", () => {
    const state = empty();
    split(state);
    const overview = sharingOverview(state);
    expect(overview.expenses[0]).toMatchObject({
      disbursed: "100.00",
      myShare: expect.stringMatching(/^33\.3[34]$/u),
    });
    const sides = balanceSides([
      { person: "A", balance: "10.01" },
      { person: "B", balance: "-0.02" },
      { person: "C", balance: "0.00" },
    ]);
    expect(sides).toMatchObject({ owedTotal: "10.01", owingTotal: "0.02" });
    expect(sides.owed.map((b) => b.person)).toEqual(["A"]);
  });

  it("says what is left to assign in a split typed by amounts", () => {
    expect(splitRemaining("100.00", ["33.33", "33.33"])).toBe("33.34");
    expect(splitRemaining("100.00", ["60.00", "40.01"])).toBe("-0.01");
    expect(splitRemaining(null, ["1.00"])).toBeNull();
  });

  it("measures how far a closed period moved since closing", () => {
    expect(
      closingDrift({ currentResult: "100.00", totals: { result: "99.99" } }),
    ).toBe("0.01");
  });
});

describe("sharing screen", () => {
  it("shows one split with what remains open and only active BRL accounts", () => {
    const state = empty();
    const expense = split(state, "90.00");
    const accounts = [
      {
        id: account,
        nickname: "Conta sintética",
        currency: "BRL",
        archived: false,
      },
      {
        id: "a2",
        nickname: "Conta em dólar",
        currency: "USD",
        archived: false,
      },
      {
        id: "a3",
        nickname: "Conta arquivada",
        currency: "BRL",
        archived: true,
      },
    ];
    const page = sharingDetailPage(
      { state, accounts, today: "2026-11-12" },
      expense.id,
    );
    expect(page.obligation).toBeUndefined();
    expect(page.expense?.open).toEqual([
      { person: "Pessoa A", amount: "30.00" },
      { person: "Pessoa B", amount: "30.00" },
    ]);
    expect(page.accounts.map((item) => item.id)).toEqual([account]);
    expect(() =>
      sharingDetailPage({ state, accounts, today: "2026-11-12" }, "missing"),
    ).toThrow(expect.objectContaining({ code: "notFound" }));
  });
});

describe("sharing list screen", () => {
  const accounts = [
    {
      id: account,
      nickname: "Conta sintética",
      currency: "BRL",
      archived: false,
    },
    { id: "a2", nickname: "Conta em dólar", currency: "USD", archived: false },
  ];
  const recentEntry = (id: string, date: string, currency = "BRL") => ({
    id,
    date,
    description: `Despesa ${id}`,
    amount: "-12.34",
    currency,
  });

  it("sums each side, lists the people and offers unlinked recent BRL expenses, newest first", () => {
    const state = empty();
    split(state, "90.00");
    createObligation(state, {
      requestId: context.newId(),
      description: "Empréstimo sintético",
      date: "2026-11-05",
      amount: "15.50",
      debtor: me,
      creditor: "Pessoa C",
    });
    state.expenses[0]!.entryId = "linked";
    const page = sharingPage({
      state,
      accounts,
      recent: [
        recentEntry("older", "2026-11-01"),
        recentEntry("linked", "2026-11-02"),
        recentEntry("dollar", "2026-11-03", "USD"),
        recentEntry("newer", "2026-11-04"),
      ],
      today: "2026-11-12",
    });
    expect(page.owedTotal).toBe("60.00");
    expect(page.owingTotal).toBe("15.50");
    expect(page.people).toEqual(["Pessoa A", "Pessoa B", "Pessoa C"]);
    expect(page.person).toBeNull();
    expect(page.payable.map((item) => item.id)).toEqual([account]);
    expect(page.entries.map((item) => item.id)).toEqual(["newer", "older"]);
    expect(page.expenses).toHaveLength(1);
    expect(page.obligations).toHaveLength(1);
  });

  it("starts from the expense or purchase the person came to split", () => {
    const spent = {
      ...recentEntry("old", "2026-01-05"),
      kind: "expense" as const,
      currency: "BRL" as const,
    };
    const sources = {
      state: empty(),
      accounts,
      recent: [],
      today: "2026-11-12",
      entries: [spent, { ...spent, id: "salary", kind: "income" as const }],
      charges: [
        {
          id: "charge",
          kind: "purchase" as const,
          date: "2026-11-03",
          description: "Jantar sintético",
          amount: "90.00",
        },
      ],
    };
    const start = (id: string | null) => sharingPage(sources, null, id).start;
    expect(start("old")).toEqual({
      entryId: "old",
      date: "2026-01-05",
      description: spent.description,
      total: spent.amount,
    });
    // A purchase on a card is no ledger entry: the split only copies it.
    expect(start("charge")).toMatchObject({ entryId: null, total: "90.00" });
    expect(start("salary")).toBeNull();
    expect(start("unknown")).toBeNull();
    expect(start(null)).toBeNull();
    // Already split: it is not split again.
    split(sources.state);
    sources.state.expenses[0]!.entryId = "old";
    expect(start("old")).toBeNull();
  });

  it("narrows the lists to a known person and ignores an unknown one", () => {
    const state = empty();
    split(state);
    createObligation(state, {
      requestId: context.newId(),
      description: "Empréstimo sintético",
      date: "2026-11-05",
      amount: "15.50",
      debtor: me,
      creditor: "Pessoa C",
    });
    const sources = { state, accounts, recent: [], today: "2026-11-12" };
    const forC = sharingPage(sources, "Pessoa C");
    expect(forC.person).toBe("Pessoa C");
    expect(forC.expenses).toEqual([]);
    expect(forC.obligations).toHaveLength(1);
    const unknown = sharingPage(sources, "Pessoa desconhecida");
    expect(unknown.person).toBeNull();
    expect(unknown.expenses).toHaveLength(1);
    // Balances always cover everyone, whatever the filter.
    expect(forC.owedTotal).toBe(unknown.owedTotal);
  });

  it("offers at most the configured number of expenses and shows zero for an empty space", () => {
    const recent = Array.from({ length: linkableExpenseLimit + 5 }, (_, i) =>
      recentEntry(`e${i}`, `2026-10-${String((i % 28) + 1).padStart(2, "0")}`),
    );
    const page = sharingPage({
      state: empty(),
      accounts,
      recent,
      today: "2026-11-12",
    });
    expect(page.entries).toHaveLength(linkableExpenseLimit);
    expect(page.owedTotal).toBe("0.00");
    expect(page.owingTotal).toBe("0.00");
    expect(page.people).toEqual([]);
  });
});

describe("report screen", () => {
  it("keeps 200 rows of each section on screen with the full count", () => {
    const rows = Array.from({ length: 250 }, (_, index) => [
      { kind: "text", value: `Linha sintética ${index}` },
    ]);
    const page = reportDetailPage(
      {
        id: "report-synthetic",
        version: 1,
        type: "summary",
        from: "2026-11-01",
        to: "2026-11-10",
        number: 1,
        generatedAt: "2026-11-10T12:00:00.000Z",
        origin: "manual",
        document: {
          type: "summary",
          from: "2026-11-01",
          to: "2026-11-10",
          currency: "BRL",
          basis: "cash",
          accountNames: [],
          generatedAt: "2026-11-10T12:00:00.000Z",
          sections: [{ key: "synthetic", columns: ["name"], rows }],
          limitations: [],
        },
      } as never,
      undefined,
    );
    expect(page.version.document.sections[0]!.rows).toHaveLength(200);
    expect(page.totalRows.synthetic).toBe(250);
    expect(page.closing).toBeUndefined();
  });

  it("flags a closed period whose result changed afterwards, never replacing it", () => {
    const closing = { month: "2026-10", totals: { result: "100.00" } };
    expect(closingView(closing, { result: "100.00" })).toMatchObject({
      changedSince: false,
      currentResult: "100.00",
    });
    expect(closingView(closing, { result: "80.01" })).toMatchObject({
      changedSince: true,
      currentResult: "80.01",
      totals: { result: "100.00" },
    });
    expect(closingView(closing, null).currentResult).toBe("0.00");
  });
});

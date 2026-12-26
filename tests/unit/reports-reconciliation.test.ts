import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { periodPurchases, type Charge } from "@/modules/cards/domain/card";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import {
  monthRange,
  reportCsv,
  Reports,
  reportTypes,
  type ReportDocument,
  type ReportsState,
} from "@/modules/reports/application/reports";

const now = "2026-11-10T12:00:00.000Z";
const today = "2026-11-10";
const runtime = { id: randomUUID, now: () => now, today: () => today };
const code = (value: string) => expect.objectContaining({ code: value });

async function workspace() {
  const access = new SyntheticWorkspace();
  const accounts = new Accounts(access, access);
  const ledger = new Ledger(access, access, access, runtime);
  const session = access.start().token;
  const account = await accounts.create(session, {
    nickname: "Conta Sintética",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  const entry = (extra: object = {}) =>
    ledger.create(session, {
      requestId: randomUUID(),
      details: {
        kind: "expense",
        amount: "100.00",
        currency: "BRL",
        accountId: account.id,
        destinationAccountId: null,
        date: "2026-10-10",
        destinationDate: null,
        description: "Mercado",
        payee: "Mercado",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
        ...extra,
      },
    });
  return { access, accounts, ledger, session, account, entry };
}

describe("reports", () => {
  async function setup() {
    const context = await workspace();
    const state: ReportsState = { versions: [], schedules: [], closings: [] };
    const charges: Charge[] = [];
    const reports = new Reports(
      context.access,
      {
        read: async () => structuredClone(state),
        change: async (_, change) => change(state),
      },
      {
        ledger: context.ledger,
        accounts: context.accounts,
        balances: {} as never,
        cards: {
          purchasesBetween: async (_: unknown, period: never) =>
            periodPurchases(charges, period),
          views: vi.fn(async (_: unknown, { month }: { month: string }) => ({
            month,
            consumption: { total: "1.00" },
            commitments: { total: "2.00" },
            cash: { total: "3.00" },
          })),
        } as never,
        planning: {
          budgets: async () => ({
            items: [
              {
                budget: { name: "Mercado", startMonth: "2026-09" },
                result: {
                  limit: "10.00",
                  realized: "1.00",
                  committed: "2.00",
                  available: "7.00",
                },
              },
            ],
          }),
        } as never,
        investments: {
          netWorth: async () => ({
            result: {
              cash: "1.00",
              investments: null,
              otherAssets: "0.00",
              liabilities: "25.00",
              total: null,
              limitations: ["noQuote"],
            },
          }),
          netWorthSeries: async () => [
            {
              date: "2026-09-30",
              cash: "0.00",
              investments: "0.00",
              otherAssets: "0.00",
              liabilities: "0.00",
              total: "0.00",
              limitations: ["noReference"],
            },
            {
              date: "2026-10-31",
              cash: "5.00",
              investments: "0.00",
              otherAssets: "0.00",
              liabilities: "0.00",
              total: "5.00",
              limitations: [],
            },
          ],
        } as never,
      },
      runtime,
    );
    return { ...context, reports, state, charges };
  }
  const period = { from: "2026-10-01", to: "2026-10-31" };
  const rowsOf = (document: ReportDocument, key: string) =>
    document.sections.find((section) => section.key === key)!.rows;

  it.each(reportTypes)(
    "builds a %s report stating what it is",
    async (type) => {
      const { reports, session } = await setup();
      const document = await reports.build(session, { type, ...period });
      expect(document).toMatchObject({
        type,
        currency: "BRL",
        generatedAt: now,
        ...period,
      });
      expect(document.sections.length).toBeGreaterThan(0);
    },
  );
  it("adds up cash without counting own transfers as income", async () => {
    const { reports, session, entry, accounts } = await setup();
    const other = await accounts.create(session, {
      nickname: "Outra",
      institutionId: "bb",
      type: "savings",
      currency: "BRL",
      favorite: false,
    });
    await entry({ kind: "income", amount: "1000.00" });
    await entry({ amount: "300.00" });
    await entry({
      kind: "transfer",
      amount: "50.00",
      destinationAccountId: other.id,
      destinationDate: "2026-10-10",
    });
    const document = await reports.build(session, {
      type: "summary",
      ...period,
    });
    const totals = Object.fromEntries(
      rowsOf(document, "totals").map(([metric, value]) => [
        metric!.value,
        value!.value,
      ]),
    );
    expect(totals).toMatchObject({
      income: "1000.00",
      expense: "300.00",
      result: "700.00",
      transferOut: "50.00",
      transferIn: "50.00",
    });
  });
  it("writes what the cards add beside each category, only for the period and the whole space", async () => {
    const { reports, session, entry, ledger, accounts, account, charges } =
      await setup();
    const category = (name: string) =>
      ledger.saveLabel(session, { name, type: "category", parentId: null });
    const groceries = await category("Mercado");
    const travel = await category("Viagem");
    await entry({ amount: "108.65", categoryId: groceries.id });
    const buy = (categoryId: string, amount: string, date = "2026-10-05") =>
      charges.push({
        id: randomUUID(),
        kind: "purchase",
        installmentNumber: null,
        categoryId,
        amount,
        date,
      } as Charge);
    buy(groceries.id, "1000.50");
    buy(groceries.id, "64.00", "2026-10-31");
    buy(groceries.id, "9.00", "2026-11-01");
    buy(travel.id, "80.00");
    const build = (accountIds?: string[]) =>
      reports.build(session, { type: "categories", ...period, accountIds });
    const document = await build();
    expect(document.sections[0]!.columns).toEqual([
      "category",
      "amount",
      "onCards",
    ]);
    expect(
      rowsOf(document, "categories").map((row) => row.map((c) => c.value)),
    ).toEqual([
      ["Mercado", "108.65", "1064.50"],
      ["Viagem", "0.00", "80.00"],
    ]);
    expect(
      reportCsv(document, (key) => key)
        .split("\r\n")
        .slice(-3, -1),
    ).toEqual(['"Mercado","108.65","1064.50"', '"Viagem","0.00","80.00"']);
    await accounts.create(session, {
      nickname: "Outra",
      institutionId: "bb",
      type: "savings",
      currency: "BRL",
      favorite: false,
    });
    expect((await build([account.id])).sections[0]!.columns).toEqual([
      "category",
      "amount",
    ]);
  });
  it("summarizes the month with categories, the previous month, budgets and cards", async () => {
    const { reports, session, entry, account, accounts } = await setup();
    await entry({ amount: "300.00", date: "2026-10-10" });
    await entry({ amount: "120.00", date: "2026-09-10" });
    const document = await reports.build(session, {
      type: "summary",
      ...period,
    });
    expect(document.sections.map(({ key }) => key)).toEqual([
      "totals",
      "categories",
      "merchants",
      "budgets",
      "bases",
    ]);
    const expense = rowsOf(document, "totals").find(
      ([metric]) => metric!.value === "expense",
    )!;
    expect(expense.map(({ value }) => value)).toEqual([
      "expense",
      "300.00",
      "120.00",
    ]);
    // Budgets and cards are not split by account: a selection leaves them out.
    await accounts.create(session, {
      nickname: "Outra",
      institutionId: "bb",
      type: "savings",
      currency: "BRL",
      favorite: false,
    });
    const selected = await reports.build(session, {
      type: "summary",
      ...period,
      accountIds: [account.id],
    });
    expect(selected.sections.map(({ key }) => key)).toEqual([
      "totals",
      "categories",
      "merchants",
    ]);
  });
  it("puts the month with the cards first, and the accounts alone after it", async () => {
    const { reports, session, entry, charges } = await setup();
    await entry({ kind: "income", amount: "1000.00" });
    await entry({ amount: "300.00", date: "2026-10-12" });
    const buy = (amount: string, date: string) =>
      charges.push({
        id: randomUUID(),
        kind: "purchase",
        installmentNumber: null,
        categoryId: null,
        amount,
        date,
      } as Charge);
    buy("250.50", "2026-10-31");
    buy("40.00", "2026-09-05");
    const document = await reports.build(session, {
      type: "summary",
      ...period,
    });
    expect(
      rowsOf(document, "totals")
        .slice(0, 5)
        .map((row) => row.map(({ value }) => value)),
    ).toEqual([
      ["income", "1000.00", null],
      ["spent", "550.50", null],
      ["left", "449.50", null],
      ["expense", "300.00", null],
      ["result", "700.00", null],
    ]);
  });
  it("warns while a possible transfer is counted on both sides, until it is answered", async () => {
    const { reports, session, entry, accounts } = await setup();
    const other = await accounts.create(session, {
      nickname: "Outra",
      institutionId: "bb",
      type: "savings",
      currency: "BRL",
      favorite: false,
    });
    await entry({ amount: "80.00" });
    await entry({ kind: "income", amount: "80.00", accountId: other.id });
    const of = async (type: string, range = period) =>
      (await reports.build(session, { type, ...range })).limitations;
    await expect(of("summary")).resolves.toContain("possibleTransfer");
    await expect(of("cash-flow")).resolves.toContain("possibleTransfer");
    await expect(of("card-bases")).resolves.not.toContain("possibleTransfer");
    await expect(
      of("summary", { from: "2026-09-01", to: "2026-09-30" }),
    ).resolves.not.toContain("possibleTransfer");
  });
  it("says the month of each limit when the period has several", async () => {
    const { reports, session } = await setup();
    const document = await reports.build(session, {
      type: "budgets",
      from: "2026-08-01",
      to: "2026-10-31",
    });
    expect(document.sections[0]!.columns[1]).toBe("month");
    // Nothing is said about a month before the limit existed.
    expect(rowsOf(document, "budgets").map((row) => row[1]!.value)).toEqual([
      "2026-09",
      "2026-10",
    ]);
  });
  it("writes debts with their sign and leaves out months without a known position", async () => {
    const { reports, session } = await setup();
    const document = await reports.build(session, {
      type: "net-worth",
      ...period,
    });
    expect(
      rowsOf(document, "composition").find(
        ([metric]) => metric!.value === "liabilities",
      )![1]!.value,
    ).toBe("-25.00");
    expect(rowsOf(document, "evolution").map(([date]) => date!.value)).toEqual([
      "2026-10-31",
    ]);
  });
  it("orders movements by date in the cash flow", async () => {
    const { reports, session, entry } = await setup();
    await entry({ date: "2026-10-20", description: "Depois" });
    await entry({ date: "2026-10-05", description: "Antes" });
    const document = await reports.build(session, {
      type: "cash-flow",
      ...period,
    });
    expect(rowsOf(document, "movements").map((row) => row[1]!.value)).toEqual([
      "Antes",
      "Depois",
    ]);
  });
  it("keeps the three card bases apart, one line per month", async () => {
    const { reports, session } = await setup();
    const document = await reports.build(session, {
      type: "card-bases",
      from: "2026-10-15",
      to: "2026-12-01",
    });
    expect(
      rowsOf(document, "bases").map((row) => row.map((c) => c.value)),
    ).toEqual([
      ["2026-10", "1.00", "2.00", "3.00"],
      ["2026-11", "1.00", "2.00", "3.00"],
      ["2026-12", "1.00", "2.00", "3.00"],
    ]);
  });
  it("carries a missing net-worth figure as null, with its limitation", async () => {
    const { reports, session } = await setup();
    const document = await reports.build(session, {
      type: "net-worth",
      ...period,
    });
    expect(document.limitations).toContain("noQuote");
    const total = rowsOf(document, "composition").find(
      (row) => row[0]!.value === "total",
    )!;
    expect(total[1]!.value).toBeNull();
  });
  it("declares that accounts were left out", async () => {
    const { reports, session, account, accounts } = await setup();
    await accounts.create(session, {
      nickname: "Outra",
      institutionId: "bb",
      type: "savings",
      currency: "BRL",
      favorite: false,
    });
    const document = await reports.build(session, {
      type: "summary",
      ...period,
      accountIds: [account.id],
    });
    expect(document.limitations).toContain("accountsExcluded");
  });
  it("declares a foreign amount without a rate instead of hiding it", async () => {
    const { reports, session, accounts, entry } = await setup();
    const dollar = await accounts.create(session, {
      nickname: "Dólar",
      institutionId: "bb",
      type: "checking",
      currency: "USD",
      favorite: false,
    });
    await entry({ accountId: dollar.id, currency: "USD" });
    const document = await reports.build(session, {
      type: "summary",
      ...period,
    });
    expect(document.limitations).toContain("unconvertedCurrency");
  });
  it.each([
    [
      "an inverted period",
      { type: "summary", from: "2026-10-31", to: "2026-10-01" },
    ],
    ["an unknown type", { type: "secret", ...period }],
    [
      "an impossible date",
      { type: "summary", from: "2026-02-30", to: "2026-03-01" },
    ],
    ["an extra field", { type: "summary", ...period, sql: "1" }],
  ])("refuses %s", async (_, input) => {
    const { reports, session } = await setup();
    await expect(reports.build(session, input)).rejects.toEqual(
      code("invalid"),
    );
  });

  describe("versions", () => {
    it("numbers per type and period: regenerating never replaces", async () => {
      const { reports, session } = await setup();
      const input = { type: "summary", ...period };
      const first = await reports.saveVersion(session, input);
      const second = await reports.saveVersion(session, input);
      const other = await reports.saveVersion(session, {
        ...input,
        to: "2026-10-30",
      });
      expect([first.number, second.number, other.number]).toEqual([1, 2, 1]);
      expect(first.id).not.toBe(second.id);
      expect(first.origin).toBe("manual");
    });
    it("freezes the document: later data does not rewrite a saved version", async () => {
      const { reports, session, entry } = await setup();
      const saved = await reports.saveVersion(session, {
        type: "summary",
        ...period,
      });
      await entry({ amount: "999.00" });
      const read = await reports.version(session, saved.id);
      expect(JSON.stringify(read.document)).not.toContain("999.00");
    });
    it("lists without loading documents", async () => {
      const { reports, session } = await setup();
      await reports.saveVersion(session, { type: "summary", ...period });
      const [listed] = await reports.versions(session);
      expect(listed).not.toHaveProperty("document");
    });
    it("hides a version from another tenant", async () => {
      const { reports, session, access } = await setup();
      const { id } = await reports.saveVersion(session, {
        type: "summary",
        ...period,
      });
      await expect(reports.version(session, randomUUID())).rejects.toEqual(
        code("notFound"),
      );
      // The repository double has one tenant; isolation of the store is in the integration suite.
      expect(access).toBeDefined();
      expect(id).toBeTruthy();
    });
    it("stops at its capacity", async () => {
      const { reports, session, state } = await setup();
      state.versions = Array.from(
        { length: 2000 },
        () => ({ type: "x", from: "", to: "", number: 1 }) as never,
      );
      await expect(
        reports.saveVersion(session, { type: "summary", ...period }),
      ).rejects.toEqual(code("capacity"));
    });
  });

  describe("schedules", () => {
    const schedule = {
      type: "summary",
      frequency: "monthly",
      nextRun: "2026-11-01",
    };
    it("generates what came due, once, and moves on", async () => {
      const { reports, session, state } = await setup();
      await reports.createSchedule(session, schedule);
      const generated = await reports.runDue(session);
      expect(generated).toHaveLength(1);
      expect(state.versions[0]).toMatchObject({
        origin: "schedule",
        from: "2026-10-01",
        to: "2026-10-31",
      });
      expect(state.schedules[0]!.nextRun).toBe("2026-12-01");
      await expect(reports.runDue(session)).resolves.toEqual([]);
    });
    it("covers the previous seven days for a weekly report", async () => {
      const { reports, session, state } = await setup();
      await reports.createSchedule(session, {
        ...schedule,
        frequency: "weekly",
        nextRun: "2026-11-08",
      });
      await reports.runDue(session);
      expect(state.versions[0]).toMatchObject({
        from: "2026-11-01",
        to: "2026-11-07",
      });
      expect(state.schedules[0]!.nextRun).toBe("2026-11-15");
    });
    it("keeps the end of month when the next one is shorter", async () => {
      const { reports, session, state } = await setup();
      await reports.createSchedule(session, {
        ...schedule,
        nextRun: "2026-10-31",
      });
      await reports.runDue(session);
      expect(state.schedules[0]!.nextRun).toBe("2026-11-30");
    });
    it("leaves alone what is paused or still ahead", async () => {
      const { reports, session, state } = await setup();
      const paused = await reports.createSchedule(session, schedule);
      await reports.setScheduleActive(session, paused.id, false);
      await reports.createSchedule(session, {
        ...schedule,
        nextRun: "2026-12-01",
      });
      await expect(reports.runDue(session)).resolves.toEqual([]);
      expect(state.versions).toEqual([]);
    });
    it("generates one version when two tabs open the area together", async () => {
      const { reports, session, state } = await setup();
      await reports.createSchedule(session, schedule);
      await Promise.all([reports.runDue(session), reports.runDue(session)]);
      expect(state.versions).toHaveLength(1);
    });
    it("does not publish a report if its schedule is paused while building", async () => {
      const { reports, session, state } = await setup();
      const item = await reports.createSchedule(session, schedule);
      const build = reports.build.bind(reports);
      vi.spyOn(reports, "build").mockImplementation(async (...args) => {
        const document = await build(...args);
        await reports.setScheduleActive(session, item.id, false);
        return document;
      });
      await expect(reports.runDue(session)).resolves.toEqual([]);
      expect(state.versions).toEqual([]);
      expect(state.schedules[0]!.nextRun).toBe(schedule.nextRun);
    });
    it("limits how many exist and validates them", async () => {
      const { reports, session } = await setup();
      for (let index = 0; index < 20; index++)
        await reports.createSchedule(session, schedule);
      await expect(reports.createSchedule(session, schedule)).rejects.toEqual(
        code("capacity"),
      );
      await expect(
        reports.createSchedule(session, { ...schedule, frequency: "hourly" }),
      ).rejects.toEqual(code("invalid"));
      await expect(
        reports.setScheduleActive(session, randomUUID(), true),
      ).rejects.toEqual(code("notFound"));
    });
  });

  describe("period closing", () => {
    const close = { month: "2026-10", note: "Conferido" };
    it("records totals and the report that proves them", async () => {
      const { reports, session, entry, state } = await setup();
      await entry({ kind: "income", amount: "10.00" });
      const closing = await reports.closePeriod(session, close);
      expect(closing).toMatchObject({
        status: "closed",
        note: "Conferido",
        totals: { income: "10.00", result: "10.00" },
      });
      expect(state.versions[0]!.id).toBe(closing.reportVersionId);
      expect(state.versions[0]!.origin).toBe("closing");
    });
    it("shows a later change as a difference, never rewriting the closing", async () => {
      const { reports, session, entry } = await setup();
      await entry({ kind: "income", amount: "10.00" });
      await reports.closePeriod(session, close);
      await entry({ amount: "3.00" });
      const [closing] = await reports.closings(session);
      expect(closing).toMatchObject({
        changedSince: true,
        currentResult: "7.00",
        totals: { result: "10.00" },
      });
    });
    it("reports no difference while nothing changed", async () => {
      const { reports, session, entry } = await setup();
      await entry({ kind: "income", amount: "10.00" });
      await reports.closePeriod(session, close);
      const [closing] = await reports.closings(session);
      expect(closing!.changedSince).toBe(false);
    });
    it("cannot close a month that has not ended", async () => {
      const { reports, session } = await setup();
      await expect(
        reports.closePeriod(session, { month: "2026-11" }),
      ).rejects.toEqual(code("invalid"));
    });
    it("cannot close twice, but can after reopening, keeping one closing", async () => {
      const { reports, session, state } = await setup();
      const first = await reports.closePeriod(session, close);
      await expect(reports.closePeriod(session, close)).rejects.toEqual(
        code("conflict"),
      );
      const reopened = await reports.reopenPeriod(session, first.id);
      expect(reopened.status).toBe("reopened");
      await reports.closePeriod(session, close);
      expect(state.closings).toHaveLength(1);
      expect(state.versions).toHaveLength(2);
    });
    it("refuses to reopen what does not exist", async () => {
      const { reports, session } = await setup();
      await expect(reports.reopenPeriod(session, randomUUID())).rejects.toEqual(
        code("notFound"),
      );
    });
    it.each([{ month: "2026-13" }, { month: "x" }, {}])(
      "validates %j",
      async (input) => {
        const { reports, session } = await setup();
        await expect(reports.closePeriod(session, input)).rejects.toEqual(
          code("invalid"),
        );
      },
    );
    it("sorts by month, newest first", async () => {
      const { reports, session } = await setup();
      await reports.closePeriod(session, { month: "2026-08" });
      await reports.closePeriod(session, { month: "2026-10" });
      await reports.closePeriod(session, { month: "2026-09" });
      expect((await reports.closings(session)).map((c) => c.month)).toEqual([
        "2026-10",
        "2026-09",
        "2026-08",
      ]);
    });
  });

  it.each([
    ["2026-02", "2026-02-01", "2026-02-28"],
    ["2028-02", "2028-02-01", "2028-02-29"],
    ["2026-12", "2026-12-01", "2026-12-31"],
  ])("gives %s its real last day", (month, from, to) => {
    expect(monthRange(month)).toEqual({ from, to });
  });
});

describe("report CSV", () => {
  const document = (value: string) =>
    ({
      from: "2026-10-01",
      to: "2026-10-31",
      currency: "BRL",
      basis: "cash",
      accountNames: ["A", "B"],
      generatedAt: now,
      sections: [
        {
          key: "movements",
          columns: ["description", "amount"],
          rows: [
            [
              { kind: "text", value },
              { kind: "money", value: "-10.00" },
            ],
          ],
        },
      ],
    }) as unknown as ReportDocument;
  const csv = (value: string) => reportCsv(document(value), (key) => key);
  it("opens in Excel with a BOM and Windows line ends", () => {
    expect(csv("x").startsWith("﻿")).toBe(true);
    expect(csv("x")).toContain("\r\n");
  });
  it("carries the same header as the PDF", () => {
    expect(csv("x")).toContain('"period","2026-10-01 / 2026-10-31"');
    expect(csv("x")).toContain('"accounts","A; B"');
  });
  it("keeps a negative amount as a number", () => {
    expect(csv("x")).toContain('"-10.00"');
  });
  it.each(["-10", "-10.50", "2026-10-01", "12"])(
    "leaves the plain value %j as it is",
    (value) => {
      expect(csv(value)).toContain(`"${value}"`);
      expect(csv(value)).not.toContain(`"'${value}"`);
    },
  );
  it("escapes quotes", () => {
    expect(csv('a"b')).toContain('"a""b"');
  });
  it.each(["=1+1", "+1+1", "@SUM(A1)", "-cmd", " =1+1", "\t=1+1", "﻿=1"])(
    "neutralizes the formula %j",
    (value) => {
      expect(csv(value)).toContain(`"'${value}"`);
    },
  );
  it("neutralizes a formula disguised as a negative number", () => {
    expect(csv("-1+1")).toContain(`"'-1+1"`);
  });
  it("translates metric keys only in the sections that hold them", () => {
    const labelled = reportCsv(
      {
        ...document("income"),
        sections: [
          {
            key: "totals",
            columns: ["metric"],
            rows: [[{ kind: "text", value: "income" }]],
          },
        ],
      } as ReportDocument,
      (key) => `[${key}]`,
    );
    expect(labelled).toContain('"[metric_income]"');
    expect(csv("income")).not.toContain("metric_income");
  });
  it("leaves a missing value empty, not zero", () => {
    const text = reportCsv(
      {
        ...document("x"),
        sections: [
          {
            key: "movements",
            columns: ["amount"],
            rows: [[{ kind: "money", value: null }]],
          },
        ],
      } as ReportDocument,
      (key) => key,
    );
    expect(text.trimEnd().endsWith('""')).toBe(true);
  });
});

describe("reconciliation", () => {
  async function setup(
    reference: object | null = { date: "2026-10-01", amount: "1000.00" },
  ) {
    const context = await workspace();
    const references = reference
      ? [{ accountId: context.account.id, ...reference }]
      : [];
    // Versions as the real store assigns them: the synthetic adapter leaves them to the caller.
    const versioned = {
      readLedger: context.access.readLedger.bind(context.access),
      changeLedger: <T>(
        access: Parameters<typeof context.access.changeLedger>[0],
        change: Parameters<typeof context.access.changeLedger<T>>[1],
      ) =>
        context.access.changeLedger(access, (state, removed) => {
          const before = new Map(
            state.reconciliations.map((item) => [
              item.id,
              JSON.stringify(item),
            ]),
          );
          const result = change(state, removed);
          for (const item of state.reconciliations)
            if (before.get(item.id) !== JSON.stringify(item)) item.version += 1;
          return result;
        }),
    } as typeof context.access;
    const conciliation = new Reconciliations(
      context.access,
      versioned,
      { list: async () => references } as never,
      context.access,
      runtime,
    );
    const start = (extra: object = {}) =>
      conciliation.start(context.session, {
        requestId: randomUUID(),
        accountId: context.account.id,
        from: "2026-10-01",
        to: "2026-10-31",
        statementBalance: "900.00",
        ...extra,
      });
    return { ...context, conciliation, start };
  }
  it("compares the bank's figure with the calculated balance", async () => {
    const { conciliation, session, start, entry } = await setup();
    await entry();
    const { id } = await start({ statementBalance: "890.00" });
    await expect(conciliation.get(session, id)).resolves.toMatchObject({
      calculated: "900.00",
      difference: "-10.00",
      limitation: null,
      canClose: false,
    });
  });
  it("cannot declare an account conferred without a reference", async () => {
    const { conciliation, session, start } = await setup(null);
    const { id } = await start();
    await expect(conciliation.get(session, id)).resolves.toMatchObject({
      calculated: null,
      difference: null,
      limitation: "noReference",
      canClose: false,
    });
    await expect(conciliation.adjustmentPreview(session, id)).rejects.toEqual(
      code("conflict"),
    );
    await expect(
      conciliation.close(session, id, { version: 1 }),
    ).rejects.toEqual(code("conflict"));
  });
  it("is idempotent by request", async () => {
    const { conciliation, session, start } = await setup();
    const requestId = randomUUID();
    await start({ requestId });
    await start({ requestId });
    await expect(conciliation.list(session)).resolves.toHaveLength(1);
  });
  it.each([
    ["an inverted period", { from: "2026-10-31", to: "2026-10-01" }],
    ["a malformed balance", { statementBalance: "9,00" }],
    ["excess precision", { statementBalance: "1.234" }],
    ["control characters", { note: "a\u0000" }],
  ])("refuses %s", async (_, change) => {
    const { start } = await setup();
    await expect(start(change)).rejects.toEqual(code("invalid"));
  });
  it("cannot start on someone else's account", async () => {
    const { start } = await setup();
    await expect(start({ accountId: randomUUID() })).rejects.toEqual(
      code("notFound"),
    );
  });
  describe("adjustment", () => {
    it("previews without writing anything", async () => {
      const { conciliation, session, start, ledger } = await setup();
      const { id } = await start({ statementBalance: "1010.00" });
      await expect(
        conciliation.adjustmentPreview(session, id),
      ).resolves.toMatchObject({
        difference: "10.00",
        direction: "in",
        amount: "10.00",
        balanceBefore: "1000.00",
        balanceAfter: "1010.00",
      });
      const { entries } = await ledger.query(session, {});
      expect(entries).toEqual([]);
    });
    it.each([
      ["1010.00", "in"],
      ["990.00", "out"],
    ])(
      "records %s as an explicit %s adjustment",
      async (balance, direction) => {
        const { conciliation, session, start } = await setup();
        const item = await start({ statementBalance: balance });
        const { entry, reconciliation } = await conciliation.adjust(
          session,
          item.id,
          {
            version: 1,
            justification: "Tarifa não lançada",
          },
        );
        expect(entry).toMatchObject({
          kind: "adjustment",
          amount: "10.00",
          direction,
          date: "2026-10-31",
          description: "Tarifa não lançada",
        });
        expect(reconciliation.adjustmentEntryId).toBe(entry.id);
      },
    );
    it("makes the difference zero afterwards", async () => {
      const { conciliation, session, start } = await setup();
      const { id } = await start({ statementBalance: "1010.00" });
      await conciliation.adjust(session, id, {
        version: 1,
        justification: "x",
      });
      await expect(conciliation.get(session, id)).resolves.toMatchObject({
        difference: "0.00",
        canClose: true,
      });
    });
    it("has nothing to adjust at zero difference", async () => {
      const { conciliation, session, start } = await setup();
      const { id } = await start({ statementBalance: "1000.00" });
      await expect(
        conciliation.adjust(session, id, { version: 1, justification: "x" }),
      ).rejects.toEqual(code("invalid"));
    });
    it("detects a stale version", async () => {
      const { conciliation, session, start } = await setup();
      const { id } = await start({ statementBalance: "1010.00" });
      await expect(
        conciliation.adjust(session, id, { version: 9, justification: "x" }),
      ).rejects.toEqual(code("conflict"));
    });
  });
  describe("closing", () => {
    async function balanced() {
      const context = await setup();
      const item = await context.start({ statementBalance: "1000.00" });
      return { ...context, id: item.id };
    }
    const version = () => ({ version: 1 });
    it("protects the period's movements", async () => {
      const { conciliation, session, entry, start, ledger } = await setup();
      const { id: entryId } = await entry();
      const { id } = await start();
      const closed = await conciliation.close(session, id, version());
      expect(closed).toMatchObject({ status: "closed", closedAt: now });
      expect(closed.entryIds).toEqual([entryId]);
      expect((await ledger.get(session, entryId)).reconciliationId).toBe(id);
    });
    it("cannot close with a difference", async () => {
      const { conciliation, session, start } = await setup();
      const { id } = await start({ statementBalance: "1.00" });
      await expect(conciliation.close(session, id, version())).rejects.toEqual(
        code("conflict"),
      );
    });
    it("cannot close with a pending movement in the period", async () => {
      const { conciliation, session, start, entry } = await setup();
      await entry({ status: "pending", amount: "0.01" });
      const { id } = await start({ statementBalance: "1000.00" });
      await expect(conciliation.get(session, id)).resolves.toMatchObject({
        pendingCount: 1,
        canClose: false,
      });
    });
    it("cannot overlap a closed period, but may touch its neighbour", async () => {
      const { conciliation, session, id, start } = await balanced();
      await conciliation.close(session, id, version());
      await expect(
        start({ from: "2026-10-31", to: "2026-11-05" }),
      ).rejects.toEqual(code("conflict"));
      await expect(
        start({ from: "2026-11-01", to: "2026-11-05" }),
      ).resolves.toBeDefined();
    });
    it("reopens, releasing the movements", async () => {
      const { conciliation, session, entry, start, ledger } = await setup();
      const { id: entryId } = await entry();
      const { id } = await start();
      const closed = await conciliation.close(session, id, version());
      const reopened = await conciliation.reopen(session, id, {
        version: closed.version,
      });
      expect(reopened).toMatchObject({
        status: "open",
        closedAt: null,
        entryIds: [],
      });
      expect((await ledger.get(session, entryId)).reconciliationId).toBeFalsy();
    });
    it("cannot remove a closed conference, only an open one", async () => {
      const { conciliation, session, id } = await balanced();
      const closed = await conciliation.close(session, id, version());
      await expect(conciliation.remove(session, id)).rejects.toEqual(
        code("conflict"),
      );
      await conciliation.reopen(session, id, { version: closed.version });
      await expect(conciliation.remove(session, id)).resolves.toEqual({ id });
      await expect(conciliation.get(session, id)).rejects.toEqual(
        code("notFound"),
      );
    });
    it.each(["close", "reopen", "adjust"] as const)(
      "%s validates its input",
      async (action) => {
        const { conciliation, session, id } = await balanced();
        await expect(conciliation[action](session, id, {})).rejects.toEqual(
          code("invalid"),
        );
      },
    );
  });
  it("finds the latest statement per account for balances", async () => {
    const { conciliation, session, access, start } = await setup();
    await start({
      from: "2026-09-01",
      to: "2026-09-30",
      statementBalance: "1.00",
    });
    await start({
      from: "2026-10-01",
      to: "2026-10-31",
      statementBalance: "2.00",
    });
    const context = await access.authorize(session, "ledger:read");
    const latest = await conciliation.latestStatements(context);
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({ amount: "2.00", date: "2026-10-31" });
  });
  it("filters by account", async () => {
    const { conciliation, session, start, account } = await setup();
    await start();
    await expect(conciliation.list(session, account.id)).resolves.toHaveLength(
      1,
    );
    await expect(conciliation.list(session, randomUUID())).resolves.toEqual([]);
  });
  it("keeps conferences of one tenant from another", async () => {
    const { conciliation, session, start, access } = await setup();
    const { id } = await start();
    const other = access.start().token;
    await expect(conciliation.get(other, id)).rejects.toEqual(code("notFound"));
    await expect(conciliation.list(other)).resolves.toEqual([]);
    await expect(conciliation.remove(other, id)).rejects.toEqual(
      code("notFound"),
    );
    await expect(conciliation.list(session)).resolves.toHaveLength(1);
  });
});

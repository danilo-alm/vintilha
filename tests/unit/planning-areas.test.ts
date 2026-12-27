import { describe, expect, it } from "vitest";
import {
  bankHoliday,
  bankHolidays,
  isBusinessDay,
} from "@/modules/planning/domain/calendar";
import {
  projectionMovements,
  type ProjectionMovement,
} from "@/modules/planning/domain/projection";
import {
  agendaLines,
  agendaSections,
  agendaTotals,
  monthlySeries,
  overdueInvoices,
  trailAhead,
} from "@/modules/planning/read-models/agenda";
import {
  byDeadline,
  envelopeIdeas,
  monthPlace,
  neededPerMonth,
  projectionAccounts,
  projectionLines,
  projectionSplit,
  withoutLimit,
} from "@/modules/planning/read-models/areas";
import { movementReading } from "@/modules/planning/read-models/goal-answers";

const item = (
  effectiveDate: string,
  kind: "income" | "expense",
  amount: string | null,
  more: object = {},
) =>
  ({
    type: "occurrence",
    refId: "r",
    title: "Item sintético",
    date: effectiveDate,
    effectiveDate,
    onBusinessDay: true,
    kind,
    amount,
    status: "expected",
    ...more,
  }) as never;

describe("national bank holidays by name", () => {
  it("names each one, including those that move with Easter", () => {
    expect(bankHoliday("2027-02-08")).toBe("carnival");
    expect(bankHoliday("2027-02-09")).toBe("carnival");
    expect(bankHoliday("2027-03-26")).toBe("goodFriday");
    expect(bankHoliday("2027-05-27")).toBe("corpusChristi");
    expect(bankHoliday("2026-12-25")).toBe("christmas");
    expect(bankHoliday("2026-12-24")).toBeNull();
  });
  it("counts Black Awareness Day from 2024 on, as the days off do", () => {
    expect(bankHoliday("2023-11-20")).toBeNull();
    expect(bankHoliday("2024-11-20")).toBe("blackAwareness");
    expect(isBusinessDay("2024-11-20")).toBe(false);
    expect(bankHolidays(2024).size).toBe(bankHolidays(2023).size + 1);
  });
});

describe("the agenda in sections", () => {
  it("separates what is due before the next income and says how far the last month goes", () => {
    const sections = agendaSections(
      [
        item("2026-12-28", "expense", "100.10"),
        item("2027-01-04", "income", "50.00", { title: "Bico" }),
        item("2027-01-04", "income", "900.00", { title: "Salário" }),
        item("2027-01-05", "expense", "0.20"),
        item("2027-02-05", "expense", null),
      ],
      { to: "2027-02-23", eve: "2027-01-03" },
    );
    expect(
      sections.map((one) => [
        one.key,
        one.until,
        one.through,
        one.income,
        one.in,
        one.out,
      ]),
    ).toEqual([
      ["first", "2027-01-03", null, null, "0.00", "100.10"],
      ["2027-01", null, null, "Salário", "950.00", "0.20"],
      ["2027-02", null, "2027-02-23", null, "0.00", "0.00"],
    ]);
  });
  it("leaves out of the totals what was already paid", () => {
    expect(
      agendaTotals([
        item("2026-12-01", "expense", "10.00", { status: "realized" }),
        item("2026-12-02", "expense", "0.10"),
        item("2026-12-02", "expense", "0.20"),
      ]),
    ).toEqual({ in: "0.00", out: "0.30" });
  });
  it("says why a date moved, and puts an invoice that closes after what is due that day", () => {
    const card = {
      id: "c",
      nickname: "Cartão sintético",
      institutionId: "itau",
      payAccountId: null,
    };
    const invoice = {
      cycle: "2027-01",
      closing: "2027-01-11",
      due: "2027-01-20",
      outstanding: "42.00",
      status: "open",
    };
    const lines = agendaLines(
      [
        item("2027-01-11", "expense", null, {
          type: "invoice-closing",
          refId: "c",
        }),
        item("2027-01-11", "expense", "10.00", {
          date: "2027-01-10",
          onBusinessDay: false,
          occurrence: { accountId: "a", categoryId: "x" },
        }),
      ],
      {
        accounts: [{ id: "a", nickname: "Conta sintética" }],
        cards: [{ card, invoices: [invoice] }] as never,
      },
    );
    expect(lines[0]).toMatchObject({
      account: "Conta sintética",
      categoryId: "x",
      movedBy: "weekend",
      invoice: null,
    });
    expect(lines[1]).toMatchObject({
      movedBy: null,
      institutionId: "itau",
      invoice: { due: "2027-01-20", outstanding: "42.00", card },
    });
  });
  it("announces for a closing invoice the working day on which it is really due", () => {
    // 2027-02-08 and 2027-02-09 are Carnival, when banks do not open.
    const [line] = agendaLines(
      [
        item("2027-01-28", "expense", "10.00", {
          type: "invoice-closing",
          refId: "c",
        }),
      ],
      {
        accounts: [],
        cards: [
          {
            card: { id: "c" },
            invoices: [{ closing: "2027-01-28", due: "2027-02-08" }],
          },
        ] as never,
      },
    );
    expect(line!.invoiceDue).toBe("2027-02-10");
  });
  it("brings only the invoices that are late and still owed", () => {
    const invoice = (due: string, outstanding: string, items = 1) => ({
      due,
      outstanding,
      items: Array(items).fill({}),
    });
    expect(
      overdueInvoices(
        [
          {
            card: { id: "c", nickname: "Cartão sintético" },
            invoices: [
              invoice("2026-12-10", "5.00"),
              invoice("2026-11-10", "7.00"),
              invoice("2026-10-10", "0.00"),
              invoice("2026-09-10", "3.00", 0),
              invoice("2026-12-25", "9.00"),
            ],
          },
        ] as never,
        "2026-12-25",
      ).map(({ date, amount, status }) => [date, amount, status]),
    ).toEqual([
      ["2026-11-10", "7.00", "overdue"],
      ["2026-12-10", "5.00", "overdue"],
    ]);
  });
  it("adds up only the active monthly bills, with the income first", () => {
    const series = (kind: string, amount: string, more: object = {}) => ({
      recurrence: {
        kind,
        amount,
        unit: "month",
        interval: 1,
        active: true,
        ...more,
      },
      next: "2027-01-05",
    });
    const income = series("income", "10.00");
    const small = series("expense", "0.10");
    const large = series("expense", "0.20");
    const paused = series("expense", "99.00", { active: false });
    const weekly = series("expense", "99.00", { unit: "week" });
    const ended = { ...series("expense", "99.00"), next: null };
    const result = monthlySeries([
      small,
      paused,
      large,
      weekly,
      income,
      ended,
    ] as never);
    expect(result.monthly).toEqual([income, large, small]);
    expect(result.others).toEqual([paused, weekly, ended]);
    expect(result.bills).toBe("0.30");
    expect(monthlySeries([income] as never).bills).toBeNull();
  });
});

describe("the balance ahead", () => {
  const today = "2026-12-25";
  const occurrence = (
    effectiveDate: string,
    kind: string,
    amount: string,
    more: object = {},
  ) => ({
    effectiveDate,
    kind,
    amount,
    name: "Salário",
    status: "expected",
    accountId: "a",
    ...more,
  });
  it("adds each day once, only in the everyday accounts, and marks what matters", () => {
    const steps = trailAhead(
      { balance: "1000.00", accountIds: ["a"] },
      {
        occurrences: [
          occurrence("2026-12-28", "expense", "600.00"),
          occurrence("2027-01-04", "income", "2000.00"),
          occurrence("2027-01-04", "income", "5000.00", { accountId: "b" }),
          occurrence("2027-01-05", "expense", "10.00"),
          occurrence("2027-01-06", "expense", "70.00", { status: "realized" }),
          occurrence("2027-03-30", "expense", "70.00"),
        ],
        invoices: [
          { due: "2027-01-08", outstanding: "900.00" },
          { due: "2027-01-09", outstanding: "0.00" },
        ],
        pending: [
          { accountId: "a", date: "2026-12-20", amount: "-1.00" },
          { accountId: "b", date: "2026-12-27", amount: "-5.00" },
        ],
      } as never,
      { today, days: 60 },
    );
    expect(steps.map(({ date, value, kind }) => [date, value, kind])).toEqual([
      ["2026-12-25", "1000.00", "today"],
      ["2026-12-25", "999.00", "small"],
      ["2026-12-28", "399.00", "low"],
      ["2027-01-04", "2399.00", "income"],
      ["2027-01-05", "2389.00", "small"],
      ["2027-01-08", "1489.00", "expected"],
      ["2027-02-23", "1489.00", "end"],
    ]);
    expect(steps[3]!.income).toBe("Salário");
    expect(
      steps.map(({ events }) =>
        events.map(({ kind, name, amount }) => [kind, name, amount]),
      ),
    ).toEqual([
      [],
      [["pending", null, "-1.00"]],
      [["bill", "Salário", "-600.00"]],
      [["income", "Salário", "2000.00"]],
      [["bill", "Salário", "-10.00"]],
      [["invoice", null, "-900.00"]],
      [],
    ]);
    expect(steps.at(-1)!.at).toBe(1);
  });
});

describe("limits and envelopes", () => {
  it("places today only in the month in progress", () => {
    expect(monthPlace("2026-12", "2026-12-31")).toEqual({
      day: 31,
      days: 31,
      share: 100,
    });
    expect(monthPlace("2027-01", "2026-12-31")).toBeNull();
  });
  it("adds up what was spent outside every limit, without the children of a limited one", () => {
    const spent = (categoryId: string, amount: string, more: object = {}) => ({
      date: "2026-12-10",
      kind: "expense",
      status: "posted",
      amount,
      currency: "BRL",
      categoryId,
      ...more,
    });
    const ids = ["food", "market", "pet", "health", "idle"];
    const facts = {
      today: "2026-12-25",
      parents: new Map(ids.map((id) => [id, id === "market" ? "food" : null])),
      charges: [],
      occurrences: [],
      entries: [
        spent("market", "500.00"),
        spent("health", "0.10"),
        spent("pet", "0.20"),
        spent("pet", "90.00", { date: "2026-11-30" }),
      ],
    };
    const categories = ids.map((id) => ({ id, name: id }));
    const limit = (categoryId: string | null) => ({
      categoryId,
      archived: false,
      cardBase: "commitments" as const,
    });
    const read = (...budgets: ReturnType<typeof limit>[]) =>
      withoutLimit(budgets, categories, "2026-12", facts as never);
    expect(read(limit(null), limit("food"))).toEqual({
      categories: [
        { id: "pet", name: "pet" },
        { id: "health", name: "health" },
      ],
      total: "0.30",
    });
    expect(read(limit("food"), limit("pet"), limit("health"))).toBeNull();
  });
  it("suggests envelopes from the largest limits that no active envelope covers", () => {
    const budget = (id: string, limit: string, more: object = {}) => ({
      id,
      name: id,
      categoryId: id,
      limit,
      archived: false,
      ...more,
    });
    expect(
      envelopeIdeas(
        [
          budget("a", "9.00"),
          budget("b", "100.00"),
          budget("c", "50.00"),
          budget("all", "999.00", { categoryId: null }),
          budget("old", "999.00", { archived: true }),
          budget("used", "999.00"),
        ],
        [
          { categoryIds: ["used"], archived: false },
          { categoryIds: ["c"], archived: true },
        ],
      ).map(({ id }) => id),
    ).toEqual(["b", "c", "a"]);
  });
});

describe("goals by date", () => {
  const goal = (
    name: string,
    deadline: string | null,
    priority: 1 | 2 | 3 = 2,
  ) => ({
    goal: { name, deadline, priority },
  });
  it("goes from the nearest date to the farthest, and the ones without a date last", () => {
    expect(
      byDeadline([
        goal("sem data", null),
        goal("longe", "2030-01-01"),
        goal("b", "2027-01-01"),
        goal("a", "2027-01-01"),
        goal("antes", "2027-01-01", 1),
      ]).map((one) => one.goal.name),
    ).toEqual(["antes", "a", "b", "longe", "sem data"]);
  });
  it("adds up what the active ones ask for, exactly", () => {
    const asks = (monthlyNeeded: string | null, status = "active") => ({
      goal: { status },
      progress: { monthlyNeeded },
    });
    expect(
      neededPerMonth([
        asks("0.10"),
        asks("0.20"),
        asks(null),
        asks("9", "completed"),
      ]),
    ).toBe("0.30");
    expect(neededPerMonth([asks(null), asks("0.00")])).toBeNull();
  });
  it("reads a movement: where the goal goes, and what neither side can give", () => {
    const held = { reserved: "100.00", target: "400.00" };
    expect(movementReading("100,00", "reserve", held, "100.00")).toEqual({
      signed: "100.00",
      after: "200.00",
      percent: 50,
      short: false,
      beyond: false,
    });
    expect(movementReading("100,01", "reserve", held, "100.00").short).toBe(
      true,
    );
    // Without a known balance nothing can be said about the account.
    expect(movementReading("999,00", "reserve", held, null).short).toBe(false);
    expect(movementReading("100,00", "take", held, "0.00")).toMatchObject({
      signed: "-100.00",
      after: "0.00",
      beyond: false,
      short: false,
    });
    expect(movementReading("100,01", "take", held, null).beyond).toBe(true);
    expect(
      movementReading("", "reserve", { reserved: "5.00", target: null }, null),
    ).toMatchObject({ signed: null, after: "5.00", percent: null });
  });
});

describe("how the projection gets to its value", () => {
  const input = {
    today: "2026-12-25",
    until: "2027-01-04",
    occurrences: [
      {
        status: "expected",
        effectiveDate: "2027-01-04",
        kind: "income",
        recurrenceId: "s",
        name: "Salário",
        accountId: "a",
        amount: "7860",
      },
      {
        status: "expected",
        effectiveDate: "2026-12-28",
        kind: "expense",
        recurrenceId: "c",
        name: "Condomínio",
        accountId: "a",
        amount: "684.90",
      },
      {
        status: "realized",
        effectiveDate: "2026-12-28",
        kind: "expense",
        recurrenceId: "x",
        name: "Paga",
        accountId: "a",
        amount: "1",
      },
      {
        status: "expected",
        effectiveDate: "2027-01-05",
        kind: "expense",
        recurrenceId: "x",
        name: "Depois",
        accountId: "a",
        amount: "1",
      },
    ],
    invoices: [
      {
        due: "2026-12-28",
        outstanding: "1526.20",
        cardId: "card",
        accountId: null,
      },
      {
        due: "2026-12-29",
        outstanding: "0.00",
        cardId: "card",
        accountId: null,
      },
    ],
    pending: [
      { date: "2026-12-01", accountId: "b", name: null, amount: "-10.00" },
    ],
  };
  const total = (rows: readonly { amount: string }[]) =>
    rows.reduce((sum, { amount }) => sum + Math.round(Number(amount) * 100), 0);
  it("lists what comes in first and always closes on the same total", () => {
    const movements = projectionMovements(input as never);
    expect(movements.map(({ kind, amount }) => [kind, amount])).toEqual([
      ["pending", "-10.00"],
      ["bill", "-684.90"],
      ["invoice", "-1526.20"],
      ["income", "7860.00"],
    ]);
    const lines = projectionLines(movements);
    expect(lines.map(({ kind }) => kind)).toEqual([
      "income",
      "pending",
      "bill",
      "invoice",
    ]);
    expect(lines[3]).toMatchObject({ refId: "card", name: null, count: 1 });
    expect(total(lines)).toBe(total(movements));
  });
  it("joins the same series, and then the kinds, when there is too much to read", () => {
    const movement = (refId: string, day: number): ProjectionMovement => ({
      kind: "bill",
      refId,
      name: refId,
      accountId: "a",
      date: `2027-01-${String(day).padStart(2, "0")}`,
      amount: "-0.10",
    });
    const few = [1, 2, 3].flatMap((day) =>
      ["a", "b", "c"].map((id) => movement(id, day)),
    );
    expect(projectionLines(few)).toEqual(
      ["a", "b", "c"].map((id) =>
        expect.objectContaining({
          name: id,
          date: null,
          count: 3,
          amount: "-0.30",
        }),
      ),
    );
    const many = Array.from({ length: 9 }, (_, n) => movement(`s${n}`, n + 1));
    expect(projectionLines(many)).toEqual([
      expect.objectContaining({
        refId: null,
        name: null,
        count: 9,
        amount: "-0.90",
      }),
    ]);
  });
  it("puts the accounts that move first and sums the ones that stay as they are", () => {
    const row = (
      accountId: string,
      balance: string | null,
      reserved = "0.00",
    ) => ({
      accountId,
      name: accountId,
      balance,
      reserved,
    });
    const result = projectionAccounts(
      [
        row("still", "1.10"),
        row("still2", "2.20"),
        row("goal", "900.00", "5.00"),
        row("a", "10.00"),
        row("unknown", null),
      ],
      projectionMovements(input as never),
    );
    expect(result.changed.map(({ accountId }) => accountId)).toEqual([
      "a",
      "goal",
      "unknown",
    ]);
    expect(result.changed[0]).toMatchObject({ in: "7860.00", out: "-684.90" });
    expect(result.still).toEqual({ names: ["still", "still2"], total: "3.30" });
  });
  it("splits what is left into free and set aside, and says nothing without a balance", () => {
    expect(projectionSplit({ projected: null, reserved: "1.00" })).toBeNull();
    expect(projectionSplit({ projected: "75.00", reserved: "25.00" })).toEqual({
      subtotal: "100.00",
      shares: { free: 75, reserved: 25 },
    });
  });
});

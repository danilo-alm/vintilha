import { describe, expect, it } from "vitest";
import {
  addDays,
  bankHolidays,
  easter,
  isBusinessDay,
  nextBusinessDay,
} from "@/modules/planning/domain/calendar";
import {
  linkCandidates,
  occurrences,
  seriesDates,
  suggestRecurrences,
  type HistoryEntry,
  type Recurrence,
} from "@/modules/planning/domain/recurrence";
import {
  budgetMonth,
  type Budget,
  type BudgetFacts,
} from "@/modules/planning/domain/budget";
import {
  allocations,
  goalProgress,
  reserved,
  type Goal,
} from "@/modules/planning/domain/goal";
import {
  cashSeries,
  compareSeries,
  projectCash,
} from "@/modules/planning/domain/projection";

const rec = (over: Partial<Recurrence> = {}): Recurrence => ({
  id: "r1",
  version: 1,
  name: "Aluguel",
  kind: "expense",
  amount: "1000.00",
  amountType: "fixed",
  unit: "month",
  interval: 1,
  startDate: "2026-01-31",
  endDate: null,
  accountId: "a1",
  categoryId: null,
  active: true,
  exceptions: [],
  links: [],
  ...over,
});

describe("Brazilian bank calendar", () => {
  it("computes Easter and the movable holidays", () => {
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2025)).toBe("2025-04-20");
    const holidays = bankHolidays(2026);
    expect(holidays.has("2026-04-03")).toBe(true); // Good Friday
    expect(holidays.has("2026-02-16")).toBe(true); // Carnival Monday
    expect(holidays.has("2026-06-04")).toBe(true); // Corpus Christi
    expect(holidays.has("2026-11-20")).toBe(true);
    expect(bankHolidays(2020).has("2020-11-20")).toBe(false);
  });
  it("moves a weekend or holiday due date to the next business day", () => {
    expect(isBusinessDay("2026-11-14")).toBe(false); // Saturday
    expect(nextBusinessDay("2026-11-14")).toBe("2026-11-16");
    expect(nextBusinessDay("2026-11-02")).toBe("2026-11-03");
    expect(nextBusinessDay("2026-12-24")).toBe("2026-12-24");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("recurrence series", () => {
  it("keeps the anchor day and clamps short months without drifting", () => {
    expect(seriesDates(rec(), "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
    expect(
      seriesDates(
        rec({ startDate: "2028-02-29", unit: "year" }),
        "2028-01-01",
        "2032-12-31",
      ),
    ).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });
  it("supports weekly, biweekly, quarterly and an end date", () => {
    expect(
      seriesDates(
        rec({ unit: "week", interval: 2, startDate: "2026-11-02" }),
        "2026-11-01",
        "2026-12-15",
      ),
    ).toEqual(["2026-11-02", "2026-11-16", "2026-11-30", "2026-12-14"]);
    expect(
      seriesDates(
        rec({ interval: 3, startDate: "2026-01-10", endDate: "2026-08-01" }),
        "2026-01-01",
        "2026-12-31",
      ),
    ).toEqual(["2026-01-10", "2026-04-10", "2026-07-10"]);
  });
  it("skips, overrides, links and ends without showing a paid item as expected", () => {
    const series = rec({
      startDate: "2026-11-14",
      amount: "100.00",
      exceptions: [
        { date: "2026-12-14", action: "skip" },
        { date: "2027-01-14", action: "override", amount: "130.00" },
      ],
      links: [{ date: "2026-11-14", entryId: "e1" }],
    });
    const list = occurrences(series, "2026-11-01", "2027-02-28");
    expect(list.map((o) => [o.date, o.status, o.amount])).toEqual([
      ["2026-11-14", "realized", "100.00"],
      ["2026-12-14", "skipped", "100.00"],
      ["2027-01-14", "expected", "130.00"],
      ["2027-02-14", "expected", "100.00"],
    ]);
    // A Saturday due date is scheduled on the 14th but debited on the next business day.
    expect(list[0]).toMatchObject({
      onBusinessDay: false,
      effectiveDate: "2026-11-16",
    });
    expect(
      occurrences(rec({ active: false }), "2026-01-01", "2026-12-31"),
    ).toEqual([]);
  });
  it("suggests a recurrence from monthly history, remembers a dismissal and relearns on change", () => {
    const base = (id: string, date: string, amount: string): HistoryEntry => ({
      id,
      kind: "expense",
      status: "posted",
      date,
      amount,
      accountId: "a1",
      description: "Streaming",
      payee: "Serviço Inventado",
    });
    const history = [
      base("1", "2026-08-05", "39.90"),
      base("2", "2026-09-05", "39.90"),
      base("3", "2026-10-06", "39.90"),
    ];
    const [suggestion] = suggestRecurrences(history, [], []);
    expect(suggestion).toMatchObject({
      amount: "39.90",
      dayOfMonth: 6,
      count: 3,
    });
    const dismissed = [
      { key: suggestion!.key, signature: suggestion!.signature },
    ];
    expect(suggestRecurrences(history, [], dismissed)).toEqual([]);
    const changed = [...history, base("4", "2026-11-05", "49.90")];
    // Price changed beyond 10%: no longer a stable pattern, so no suggestion either.
    expect(suggestRecurrences(changed, [], dismissed)).toEqual([]);
    const next = [...history, base("5", "2026-11-04", "39.90")];
    expect(suggestRecurrences(next, [], dismissed)).toHaveLength(1);
    expect(
      suggestRecurrences(
        history,
        [rec({ name: "serviço inventado", accountId: "a1" })],
        [],
      ),
    ).toEqual([]);
    expect(suggestRecurrences(history.slice(0, 2), [], [])).toEqual([]);
  });
  it("only offers nearby posted entries as link candidates", () => {
    const [occurrence] = occurrences(
      rec({ startDate: "2026-11-10" }),
      "2026-11-01",
      "2026-11-30",
    );
    const entries: HistoryEntry[] = [
      {
        id: "near",
        kind: "expense",
        status: "posted",
        date: "2026-11-11",
        amount: "1000.00",
        accountId: "a1",
        description: "x",
        payee: "",
      },
      {
        id: "far",
        kind: "expense",
        status: "posted",
        date: "2026-11-25",
        amount: "1000.00",
        accountId: "a1",
        description: "x",
        payee: "",
      },
      {
        id: "pending",
        kind: "expense",
        status: "pending",
        date: "2026-11-10",
        amount: "1000.00",
        accountId: "a1",
        description: "x",
        payee: "",
      },
    ];
    expect(linkCandidates(occurrence!, entries).map((e) => e.id)).toEqual([
      "near",
    ]);
  });
});

const budget = (over: Partial<Budget> = {}): Budget => ({
  id: "b1",
  version: 1,
  archived: false,
  name: "Mercado",
  categoryId: "food",
  limit: "1000.00",
  startMonth: "2026-09",
  carryOver: "reset",
  cardBase: "commitments",
  alertPercent: 80,
  ...over,
});
const facts = (over: Partial<BudgetFacts> = {}): BudgetFacts => ({
  entries: [],
  charges: [],
  occurrences: [],
  parents: new Map([
    ["food", null],
    ["groceries", "food"],
    ["leisure", null],
  ]),
  today: "2026-11-15",
  ...over,
});
const expense = (
  date: string,
  amount: string,
  categoryId: string | null,
  status: "posted" | "pending" = "posted",
) => ({
  date,
  amount,
  kind: "expense" as const,
  status,
  categoryId,
});

describe("budgets", () => {
  it("includes subcategories once and separates realized from committed", () => {
    const result = budgetMonth(
      budget(),
      "2026-11",
      facts({
        entries: [
          expense("2026-11-03", "300.00", "food"),
          expense("2026-11-04", "200.00", "groceries"),
          expense("2026-11-05", "999.00", "leisure"),
          expense("2026-11-20", "150.00", "groceries", "pending"),
          // A card payment is cash, not spending, even when mis-categorized.
          {
            ...expense("2026-11-06", "400.00", "food"),
            cardPayment: { cardId: "c" },
          },
        ],
        occurrences: [
          {
            recurrenceId: "r",
            name: "x",
            kind: "expense",
            date: "2026-11-25",
            effectiveDate: "2026-11-25",
            onBusinessDay: true,
            amount: "50.00",
            amountType: "fixed",
            accountId: "a",
            categoryId: "food",
            status: "expected",
            entryId: null,
            overridden: false,
          },
          {
            recurrenceId: "r",
            name: "x",
            kind: "expense",
            date: "2026-11-26",
            effectiveDate: "2026-11-26",
            onBusinessDay: true,
            amount: "70.00",
            amountType: "fixed",
            accountId: "a",
            categoryId: "food",
            status: "realized",
            entryId: "e",
            overridden: false,
          },
        ],
      }),
    );
    expect(result).toMatchObject({
      realized: "500.00",
      committed: "200.00",
      projected: "700.00",
      available: "300.00",
      percent: 70,
      state: "ok",
    });
  });
  it("overall budget counts each expense once and alerts then exceeds", () => {
    const total = budget({ categoryId: null, limit: "1000.00" });
    const month = (amount: string) =>
      budgetMonth(
        total,
        "2026-11",
        facts({
          entries: [
            expense("2026-11-02", amount, "food"),
            expense("2026-11-03", "1.00", null),
          ],
        }),
      );
    expect(month("799.00").state).toBe("alert");
    expect(month("999.01")).toMatchObject({
      state: "over",
      available: "-0.01",
      cap: "1000.00",
      exceeded: "0.01",
    });
    expect(month("999.00").exceeded).toBeNull();
    expect(month("100.00").state).toBe("ok");
  });
  it("carries unused balance only when asked and never carries a deficit", () => {
    const entries = [
      expense("2026-09-10", "400.00", "food"),
      expense("2026-10-10", "1500.00", "food"),
      expense("2026-11-10", "100.00", "food"),
    ];
    const carried = budgetMonth(
      budget({ carryOver: "carry" }),
      "2026-11",
      facts({ entries }),
    );
    // Sept leaves 600; Oct spends 1500 of 1600 and leaves 100; Nov cap is 1100.
    expect(carried.carryIn).toBe("100.00");
    expect(carried.available).toBe("1000.00");
    expect(budgetMonth(budget(), "2026-11", facts({ entries })).carryIn).toBe(
      "0.00",
    );
  });
  it("counts card spending by the chosen base and attributes refunds to the purchase category", () => {
    const purchase = {
      id: "p",
      version: 1,
      cardId: "c",
      kind: "purchase" as const,
      date: "2026-10-20",
      description: "x",
      merchant: "",
      amount: "300.00",
      installments: 3,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: "groceries",
      refundOf: null,
      requestId: null,
    };
    const refund = {
      ...purchase,
      id: "f",
      kind: "refund" as const,
      amount: "40.00",
      installments: 1,
      firstCycle: "2026-11",
      date: "2026-11-02",
      categoryId: null,
      refundOf: "p",
    };
    const commitments = budgetMonth(
      budget(),
      "2026-11",
      facts({ charges: [purchase, refund] }),
    );
    expect(commitments.realized).toBe("60.00"); // 100 installment - 40 refund
    const consumption = budgetMonth(
      budget({ cardBase: "consumption" }),
      "2026-10",
      facts({ charges: [purchase, refund] }),
    );
    expect(consumption.realized).toBe("300.00");
    expect(
      budgetMonth(
        budget({ cardBase: "consumption" }),
        "2026-11",
        facts({ charges: [purchase, refund] }),
      ).realized,
    ).toBe("0.00");
  });
});

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1",
  version: 1,
  kind: "goal",
  name: "Viagem",
  target: "1200.00",
  deadline: "2027-05-15",
  priority: 1,
  accountId: "a1",
  categoryId: null,
  emergencyMonths: null,
  essentialCategoryIds: [],
  essentialMonthly: null,
  status: "active",
  contributions: [{ id: "c1", date: "2026-11-01", amount: "200.00", note: "" }],
  ...over,
});
describe("goals and reserves", () => {
  it("computes progress, the monthly need and the effect of moving the deadline", () => {
    const p = goalProgress(goal(), "2026-11-15", null);
    expect(p).toMatchObject({
      reserved: "200.00",
      remaining: "1000.00",
      percent: 16,
      monthsLeft: 6,
    });
    expect(p.monthlyNeeded).toBe("166.67");
    expect(p.delayed).toEqual({ months: 3, monthlyNeeded: "111.12" });
    expect(p.anticipated).toEqual({ months: 3, monthlyNeeded: "333.34" });
  });
  it("derives the emergency target from essential spending and never from missing data", () => {
    const emergency = goal({
      kind: "emergency",
      target: null,
      emergencyMonths: 6,
      deadline: null,
    });
    expect(goalProgress(emergency, "2026-11-15", "2000.00").target).toBe(
      "12000.00",
    );
    expect(goalProgress(emergency, "2026-11-15", null).target).toBeNull();
    expect(
      goalProgress(
        { ...emergency, essentialMonthly: "1500.00" },
        "2026-11-15",
        "2000.00",
      ).target,
    ).toBe("9000.00");
  });
  it("says how many months of essentials the reserve covers, rounding down", () => {
    const emergency = goal({
      kind: "emergency",
      target: null,
      emergencyMonths: 6,
      deadline: null,
    });
    // 200 ÷ 105 = 1.904…
    expect(goalProgress(emergency, "2026-11-15", "105.00").emergency).toEqual({
      monthlyBase: "105.00",
      source: "average",
      monthsCovered: "1.9",
    });
    expect(
      goalProgress(
        { ...emergency, essentialMonthly: "100.00" },
        "2026-11-15",
        "105.00",
      ).emergency,
    ).toMatchObject({ source: "informed", monthsCovered: "2" });
    // Unknown spending is never zero months, and other goals do not cover months.
    expect(goalProgress(emergency, "2026-11-15", null).emergency).toBeNull();
    expect(goalProgress(goal(), "2026-11-15", "105.00").emergency).toBeNull();
  });
  it("releases the reserve when completed and flags over-allocation of one balance", () => {
    expect(reserved(goal({ status: "completed" })).toFixed(2)).toBe("0.00");
    const goals = [
      goal({ id: "a" }),
      goal({
        id: "b",
        contributions: [
          { id: "x", date: "2026-11-01", amount: "500.00", note: "" },
        ],
      }),
      goal({ id: "c", accountId: "a2" }),
    ];
    expect(
      allocations(
        goals,
        new Map([
          ["a1", "600.00"],
          ["a2", null],
        ]),
      ),
    ).toEqual([
      {
        accountId: "a1",
        reserved: "700.00",
        balance: "600.00",
        free: "0.00",
        status: "over",
      },
      {
        accountId: "a2",
        reserved: "200.00",
        balance: null,
        free: null,
        status: "unknown",
      },
    ]);
  });
});

describe("projection", () => {
  const occurrenceList = (over: Partial<Recurrence>) =>
    occurrences(rec(over), "2026-11-01", "2026-12-31");
  it("combines balance, expected flows, invoices and reservations without counting limits", () => {
    const projection = projectCash({
      today: "2026-11-15",
      until: "2026-11-30",
      accounts: [{ id: "a1", name: "Conta", balance: "1000.00" }],
      occurrences: [
        ...occurrenceList({
          id: "salary",
          kind: "income",
          amount: "3000.00",
          startDate: "2026-11-25",
          accountId: "a1",
        }),
        ...occurrenceList({
          id: "rent",
          amount: "1200.00",
          startDate: "2026-11-20",
          accountId: "a1",
        }),
      ],
      invoices: [
        {
          cardId: "c",
          cycle: "2026-11",
          due: "2026-11-27",
          outstanding: "400.00",
          accountId: "a1",
        },
        {
          cardId: "c",
          cycle: "2026-12",
          due: "2026-12-27",
          outstanding: "999.00",
          accountId: "a1",
        },
      ],
      pending: [{ accountId: "a1", date: "2026-11-16", amount: "-50.00" }],
      reservations: [{ accountId: "a1", amount: "300.00" }],
      deductReservations: true,
    });
    expect(projection.consolidated).toMatchObject({
      incomes: "3000.00",
      expenses: "1200.00",
      invoices: "400.00",
      pending: "-50.00",
      reserved: "300.00",
      projected: "2050.00",
      deficit: false,
    });
    expect(projection.limitations).toEqual([]);
  });
  it("reports a deficit and limits the projection when a reference is missing", () => {
    const base = {
      today: "2026-11-15",
      until: "2026-11-30",
      occurrences: occurrenceList({
        amount: "1200.00",
        startDate: "2026-11-20",
        accountId: "a1",
      }),
      invoices: [],
      pending: [],
      reservations: [],
      deductReservations: false,
    };
    const deficit = projectCash({
      ...base,
      accounts: [{ id: "a1", name: "A", balance: "100.00" }],
    });
    expect(deficit.consolidated).toMatchObject({
      projected: "-1100.00",
      deficit: true,
    });
    const limited = projectCash({
      ...base,
      accounts: [
        { id: "a1", name: "A", balance: "100.00" },
        { id: "a2", name: "B", balance: null },
      ],
    });
    expect(limited.consolidated.projected).toBeNull();
    expect(limited.accounts[1]!.projected).toBeNull();
    expect(limited.limitations).toContain("noReference");
  });
  it("builds a scenario series without touching the baseline", () => {
    const months = ["2026-12", "2027-01", "2027-02"];
    const occ = occurrences(
      rec({
        id: "salary",
        kind: "income",
        amount: "3000.00",
        startDate: "2026-12-05",
        categoryId: null,
      }),
      "2026-12-01",
      "2027-02-28",
    ).concat(
      occurrences(
        rec({
          id: "x",
          amount: "1000.00",
          startDate: "2026-12-10",
          categoryId: "leisure",
        }),
        "2026-12-01",
        "2027-02-28",
      ),
    );
    const baseInput = {
      startBalance: "500.00",
      months,
      occurrences: occ,
      invoicesByMonth: { "2027-01": "200.00" },
      adjustments: [],
    };
    const baseline = cashSeries(baseInput);
    expect(baseline.map((p) => p.balance)).toEqual([
      "2500.00",
      "4300.00",
      "6300.00",
    ]);
    const scenario = cashSeries({
      ...baseInput,
      adjustments: [
        {
          type: "purchase",
          name: "TV",
          amount: "100.00",
          installments: 3,
          startMonth: "2026-12",
        },
        {
          type: "category-cut",
          name: "Menos lazer",
          categoryId: "leisure",
          percent: 50,
          startMonth: "2027-01",
          endMonth: null,
        },
        {
          type: "income-change",
          name: "Aumento",
          amount: "100.00",
          startMonth: "2027-02",
          endMonth: null,
        },
      ],
    });
    // Baseline nets 2000/1800/2000. Scenario: Dec -33.34; Jan -33.33 + 500 cut; Feb -33.33 + 500 + 100.
    expect(scenario.map((p) => p.balance)).toEqual([
      "2466.66",
      "4733.33",
      "7300.00",
    ]);
    expect(compareSeries(baseline, scenario)).toMatchObject({
      endBalanceDifference: "1000.00",
      baselineDeficits: [],
    });
    expect(
      cashSeries({ ...baseInput, startBalance: null })[0]!.balance,
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { startFlow, currentStep } from "@/modules/flows/domain/step-flow";
import type { RecurrenceDetails } from "@/modules/planning/domain/recurrence";
import {
  budgetAnswers,
  budgetDetailsOf,
  budgetProblems,
} from "@/modules/planning/read-models/budget-answers";
import {
  goalAnswers,
  goalDetailsOf,
  goalProblems,
  goalReading,
  usualDeadlines,
} from "@/modules/planning/read-models/goal-answers";
import {
  recurrenceAnswers,
  recurrenceDetailsOf,
  firstOccurrence,
  openParts,
  recurrenceProblems,
  seriesAccounts,
  suggestedRecurrence,
} from "@/modules/planning/read-models/recurrence-answers";
import {
  limitReading,
  spendingFacts,
} from "@/modules/planning/read-models/spending";
import {
  obligationAnswers,
  obligationProblems,
  obligationReading,
} from "@/modules/cards/read-models/obligation-answers";
import {
  rateDetailsOf,
  rateProblems,
} from "@/modules/currencies/read-models/rate-answers";
import {
  eventDetailsOf,
  eventEffect,
} from "@/modules/investments/read-models/asset-record-answers";
import { startProblems } from "@/modules/reconciliation/read-models/start-answers";
import {
  sharingAnswers,
  sharingDetailsOf,
  sharingProblems,
  splitReading,
} from "@/modules/sharing/read-models/sharing-answers";
import {
  ruleAnswers,
  ruleDetailsOf,
  ruleProblems,
} from "@/modules/transactions/read-models/rule-answers";
import type { Rule } from "@/modules/transactions/domain/ledger";

const id = (digit: number) =>
  `00000000-0000-4000-8000-${String(digit).padStart(12, "0")}`;
const today = "2026-12-23";
const [home, food] = [id(1), id(2)];
const entry = (date: string, amount: string, categoryId: string | null) => ({
  date,
  amount,
  categoryId,
  kind: "expense",
  status: "posted" as const,
});

describe("a flow whose answers are already known", () => {
  it("starts at the review, and at the first question otherwise", () => {
    const steps = [{ id: "a" }, { id: "b" }];
    expect(currentStep(startFlow(steps, {}, true))).toBe("review");
    expect(currentStep(startFlow(steps, {}))).toBe("a");
  });
});

describe("limit answers", () => {
  const facts = {
    entries: [
      entry("2026-09-10", "100.00", food),
      entry("2026-10-10", "200.00", food),
      entry("2026-11-10", "330.01", food),
      entry("2026-11-11", "50.00", home),
      // The current month is not over, so it is not part of the average.
      entry("2026-12-10", "999.00", food),
    ],
    charges: [],
    occurrences: [],
    parents: new Map([
      [food, null],
      [home, null],
    ]),
    today,
  };
  const scope = { categoryId: food, cardBase: "commitments" as const };
  it("compares the limit with the last three complete months", () => {
    expect(limitReading(scope, "250", facts)).toMatchObject({
      average: "210.00",
      limit: "250",
      over: 1,
      months: [
        { month: "2026-09", amount: "100.00" },
        { month: "2026-10", amount: "200.00" },
        { month: "2026-11", amount: "330.01", share: 100 },
      ],
    });
    expect(limitReading(scope, "330,01", facts).over).toBe(0);
    expect(
      limitReading({ ...scope, categoryId: null }, "", facts),
    ).toMatchObject({
      average: "226.67",
      limit: null,
      limitShare: null,
      over: null,
    });
  });
  it("counts what is in a subcategory, and has no average without spending", () => {
    const parents = new Map([
      [food, home],
      [home, null],
    ]);
    expect(
      limitReading({ ...scope, categoryId: home }, "", { ...facts, parents })
        .average,
    ).toBe("226.67");
    expect(limitReading(scope, "10", { ...facts, entries: [] })).toMatchObject({
      average: null,
      over: 0,
    });
  });
  it("reads the facts a divided entry and a card purchase leave", () => {
    const read = spendingFacts(
      { entries: [], labels: [], rates: [] },
      [],
      today,
    );
    expect(read).toMatchObject({ entries: [], occurrences: [], today });
  });
  it("is named after what it limits and refuses zero", () => {
    const answers = { ...budgetAnswers("2026-12"), limit: "0" };
    const details = budgetDetailsOf(answers, "Mercado");
    expect(details).toMatchObject({ name: "Mercado", categoryId: null });
    expect(budgetProblems(details)).toEqual(["limit"]);
    expect(
      budgetProblems(
        budgetDetailsOf(
          { ...answers, limit: "1.234,5", alertPercent: "101" },
          "Mercado",
        ),
      ),
    ).toEqual(["limit", "alertPercent"]);
  });
});

describe("goal answers", () => {
  const entries = [entry("2026-11-10", "900.00", home)];
  it("says what is missing beside the datum each kind needs", () => {
    const problems = (answers: object) =>
      goalProblems(goalDetailsOf({ ...goalAnswers(), ...answers }, "Reserva"));
    expect(problems({ kind: "goal", target: "0" })).toEqual(["target"]);
    expect(problems({ kind: "goal", target: "10" })).toEqual([]);
    expect(problems({ kind: "provision", target: "10" })).toEqual(["deadline"]);
    expect(
      problems({
        kind: "emergency",
        emergencyMonths: "61",
        essentialMonthly: "900",
      }),
    ).toEqual(["emergencyMonths"]);
    expect(problems({ kind: "emergency", emergencyMonths: "6" })).toEqual([
      "essentialCategoryIds",
      "essentialMonthly",
    ]);
  });
  it("leaves out what belongs to another kind", () => {
    const answers = {
      ...goalAnswers(),
      kind: "emergency",
      target: "10",
      categoryId: food,
      emergencyMonths: "3",
      essentialCategoryIds: `${home}|${food}`,
    };
    expect(goalDetailsOf(answers, "Reserva")).toMatchObject({
      name: "Reserva",
      target: null,
      categoryId: null,
      essentialCategoryIds: [home, food],
      essentialMonthly: null,
    });
    expect(goalDetailsOf({ ...answers, kind: "goal" })).toMatchObject({
      target: "10",
      emergencyMonths: null,
      essentialCategoryIds: [],
    });
  });
  it("reads the monthly amount and the reserve as the saved goal will", () => {
    expect(
      goalReading(
        {
          ...goalAnswers(),
          kind: "goal",
          target: "1000",
          deadline: "2027-06-23",
        },
        entries,
        today,
      ),
    ).toMatchObject({
      target: "1000.00",
      monthsLeft: 6,
      monthlyNeeded: "166.67",
    });
    expect(
      goalReading(
        {
          ...goalAnswers(),
          kind: "emergency",
          emergencyMonths: "6",
          essentialCategoryIds: home,
        },
        entries,
        today,
      ),
    ).toMatchObject({
      target: "1800.00",
      emergency: { monthlyBase: "300.00", source: "average" },
    });
    // Half-typed amounts are unknown, never zero.
    expect(
      goalReading({ ...goalAnswers(), kind: "goal", target: "," }, [], today)
        .target,
    ).toBeNull();
  });
  it("offers usual deadlines that exist in short months", () => {
    expect(usualDeadlines("2026-08-31").map(({ date }) => date)).toEqual([
      "2027-02-28",
      "2027-08-31",
      "2028-08-31",
    ]);
  });
});

describe("a series that the history suggests", () => {
  const account = (n: number, currency: string, archived = false) => ({
    id: id(n),
    currency,
    archived,
  });
  const suggestion = (accountId: string) =>
    ({
      key: "sintetica",
      name: "Assinatura sintética",
      kind: "expense",
      amount: "24.00",
      accountId,
      lastDate: "2026-11-14",
      dayOfMonth: 14,
    }) as unknown as Parameters<typeof suggestedRecurrence>[0];
  const open = seriesAccounts([
    account(1, "BRL"),
    account(2, "USD"),
    account(3, "BRL", true),
  ]);
  it("goes only to an open account in reais", () => {
    expect(open.map((item) => item.id)).toEqual([id(1)]);
    expect(suggestedRecurrence(suggestion(id(1)), open)).toMatchObject({
      name: "Assinatura sintética",
      amount: "24.00",
      amountType: "estimated",
      startDate: "2026-11-14",
      accountId: id(1),
    });
  });
  it("never offers an amount in dollars as if it were in reais", () => {
    expect(suggestedRecurrence(suggestion(id(2)), open)).toBeUndefined();
    expect(suggestedRecurrence(suggestion(id(3)), open)).toBeUndefined();
  });
});

describe("recurrence answers", () => {
  const start = { today, accountId: id(9) };
  const details = (over: Partial<RecurrenceDetails> = {}) => ({
    ...recurrenceDetailsOf({
      ...recurrenceAnswers(start),
      name: " Aluguel ",
      amount: "1500,5",
      startDate: "2027-01-31",
    }),
    ...over,
  });
  it("sends what the contract takes, without a category for an income", () => {
    expect(details()).toEqual({
      name: "Aluguel",
      kind: "expense",
      amount: "1500.5",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: "2027-01-31",
      endDate: null,
      accountId: id(9),
      categoryId: null,
      active: true,
    });
    expect(
      recurrenceDetailsOf({
        ...recurrenceAnswers(start, { categoryId: food }),
        kind: "income",
      }).categoryId,
    ).toBeNull();
  });
  it("refuses an interval the unit does not take and an end before the start", () => {
    const answers = {
      ...recurrenceAnswers(start, details()),
      interval: "37",
      endDate: "2027-01-30",
    };
    expect(recurrenceProblems(answers)).toEqual(["interval", "endDate"]);
    expect(recurrenceProblems({ ...answers, unit: "day" })).toEqual([
      "endDate",
    ]);
  });
  it("lists the gaps of the sentence in the order they are read", () => {
    const empty = recurrenceAnswers({ today, accountId: "" });
    expect(openParts(empty)).toEqual([
      "name",
      "startDate",
      "amount",
      "accountId",
    ]);
    const filled = recurrenceAnswers(start, details());
    expect(openParts(filled)).toEqual([]);
    expect(openParts({ ...filled, interval: "37" })).toEqual(["cadence"]);
  });
  it("finds the first date from a day on, and says why it moved", () => {
    expect(
      firstOccurrence(details({ startDate: "2027-01-10" }), today),
    ).toEqual({
      date: "2027-01-10",
      effective: "2027-01-11",
      movedBy: "weekend",
    });
    expect(
      firstOccurrence(details({ startDate: "2027-02-08" }), today),
    ).toEqual({
      date: "2027-02-08",
      effective: "2027-02-10",
      movedBy: "carnival",
    });
    const old = details({ startDate: "2020-05-10", unit: "year" });
    expect(firstOccurrence(old, today)).toEqual({
      date: "2027-05-10",
      effective: "2027-05-10",
      movedBy: null,
    });
    const over = details({ startDate: "2020-05-10", endDate: "2021-05-10" });
    expect(firstOccurrence(over, today)).toBeNull();
  });
});

describe("invoice financing answers", () => {
  const invoice = { cycle: "2026-11", outstanding: "1000.00" };
  const answers = {
    ...obligationAnswers(invoice),
    type: "invoice-installment",
    count: "10",
    installment: "120",
  };
  it("starts from what is open and reads the charges of the issuer", () => {
    expect(answers).toMatchObject({ financed: "1000.00", first: "2026-12" });
    expect(obligationReading(answers, invoice)).toMatchObject({
      total: "1200.00",
      charges: "200.00",
      aboveOutstanding: false,
    });
    expect(obligationProblems(answers, invoice)).toEqual([]);
  });
  it("refuses more than what is open, too many installments and the same cycle", () => {
    expect(
      obligationProblems(
        { ...answers, financed: "1000,01", count: "49", first: "2026-11" },
        invoice,
      ),
    ).toEqual(["count", "first", "financed"]);
  });
  it("has a single charge when it revolves, whatever was typed before", () => {
    expect(
      obligationReading({ ...answers, type: "revolving" }, invoice).total,
    ).toBe("120.00");
    expect(
      obligationProblems({ ...answers, type: "revolving", count: "" }, invoice),
    ).toEqual([]);
  });
});

describe("sharing answers", () => {
  const rows = (...list: [string, string, string][]) =>
    JSON.stringify(
      list.map(([key, person, value]) => ({ key, person, value })),
    );
  const split = {
    ...sharingAnswers(today),
    kind: "split",
    total: "100,01",
    splitDescription: "Jantar",
    people: rows(["me", "", "1"], ["p0", "Bia", "1"]),
    payer: "p0",
  };
  it("shows and sends the exact parts the server will save", () => {
    expect(splitReading(split).rows.map(({ share }) => share)).toEqual([
      "50.01",
      "50.00",
    ]);
    expect(sharingProblems(split)).toEqual([]);
    expect(sharingDetailsOf(split, id(7))).toEqual({
      requestId: id(7),
      entryId: null,
      description: "Jantar",
      date: today,
      total: "100.01",
      method: "equal",
      paidBy: "Bia",
      participants: [
        { person: "__me__", value: null },
        { person: "Bia", value: null },
      ],
    });
  });
  it("refuses repeated names and parts that do not close", () => {
    expect(
      sharingProblems({
        ...split,
        people: rows(["me", "", "1"], ["a", "Bia", "1"], ["b", "bia ", "1"]),
      }),
    ).toContain("people");
    const byAmount = {
      ...split,
      method: "amount",
      people: rows(["me", "", "60"], ["p0", "Bia", "40"]),
    };
    expect(splitReading(byAmount).remaining).toBe("0.01");
    expect(sharingProblems(byAmount)).toEqual(["people"]);
  });
  it("writes the direction as who owes whom", () => {
    const direct = {
      ...sharingAnswers(today),
      kind: "obligation",
      direction: "pay",
      person: "Bia",
      amount: "10",
      description: "Livro",
    };
    expect(sharingDetailsOf(direct, id(7))).toMatchObject({
      debtor: "__me__",
      creditor: "Bia",
    });
    expect(sharingProblems({ ...direct, person: " ", amount: "0" })).toEqual([
      "person",
      "amount",
    ]);
    expect(sharingProblems({ ...direct, person: "__me__" })).toEqual([
      "person",
    ]);
  });
});

describe("other answers", () => {
  it("names a rule after its text and refuses one that does nothing", () => {
    const answers = { ...ruleAnswers(), matchValue: " POSTO " };
    expect(ruleDetailsOf(answers)).toMatchObject({
      name: "POSTO",
      matchValue: "POSTO",
      priority: 100,
    });
    expect(ruleProblems(answers)).toEqual([""]);
    // In a saved rule, the open line is what has to say it.
    expect(ruleProblems(answers, {} as Rule)).toContain("renameTo");
    expect(ruleProblems({ ...answers, renameTo: "Combustível" })).toEqual([]);
    expect(
      ruleProblems({ ...answers, renameTo: "x", priority: "1001" }),
    ).toEqual(["priority"]);
  });
  it("gives an exchange rate a source and refuses zero", () => {
    const answers = {
      currency: "USD",
      date: today,
      rate: "5,4321",
      source: "",
    };
    const details = rateDetailsOf(answers, "Informada manualmente");
    expect(details).toMatchObject({
      rate: "5.4321",
      source: "Informada manualmente",
    });
    expect(rateProblems(details)).toEqual([]);
    expect(rateProblems({ ...details, rate: "0,00" })).toEqual(["rate"]);
    expect(rateProblems({ ...details, rate: "0.00" })).toEqual(["rate"]);
  });
  it("compares a statement only over a period that goes forward", () => {
    const answers = {
      accountId: id(9),
      from: today,
      to: "2026-12-01",
      statementBalance: "-10,5",
      note: "",
    };
    expect(startProblems(answers)).toEqual(["to"]);
    expect(startProblems({ ...answers, to: today })).toEqual([]);
  });
  it("notices swapped factors only when both can be read", () => {
    const event = (type: string, factorFrom: string, factorTo: string) =>
      eventEffect(
        eventDetailsOf(
          { type, date: "", factorFrom, factorTo, note: "" },
          id(3),
        ),
      );
    expect(event("split", "1", "2")?.swapped).toBe(false);
    expect(event("split", "2", "1")?.swapped).toBe(true);
    expect(event("reverse-split", "10", "1")?.swapped).toBe(false);
    expect(event("bonus", "10", "")).toBeNull();
  });
});

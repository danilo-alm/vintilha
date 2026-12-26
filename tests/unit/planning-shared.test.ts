import { describe, expect, it } from "vitest";
import {
  changeEnvelope,
  changeGoal,
  changeRecurrence,
  createEnvelope,
  createGoal,
  createRecurrence,
  dismissSuggestion,
} from "@/modules/planning/commands/planning";
import type { PlanningState } from "@/modules/planning/domain/state";
import {
  budgetGroups,
  budgetShares,
  byAttention,
  envelopeProgress,
  envelopesTotals,
  liveState,
  projectionSteps,
} from "@/modules/planning/read-models/planning";
import {
  agendaPage,
  budgetsOf,
  budgetsPage,
  envelopesPage,
  planningSummaryPage,
  type PlanningSources,
} from "@/modules/planning/read-models/pages";

let counter = 0;
const context = {
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const empty = (): PlanningState => ({
  budgets: [],
  goals: [],
  recurrences: [],
  scenarios: [],
  dismissals: [],
  envelopes: [],
});
const goalDetails = {
  kind: "goal" as const,
  name: "Meta sintética",
  target: "1000.00",
  deadline: "2027-05-10",
  priority: 1,
  accountId: null,
  categoryId: null,
  emergencyMonths: null,
  essentialCategoryIds: [],
  essentialMonthly: null,
};
const recurrenceDetails = {
  name: "Aluguel sintético",
  kind: "expense" as const,
  amount: "1500.00",
  amountType: "fixed" as const,
  unit: "month" as const,
  interval: 1,
  startDate: "2026-01-05",
  endDate: null,
  accountId: null,
  categoryId: null,
  active: true,
};

describe("planning commands", () => {
  it("records a contribution once per request and never reserves below zero", () => {
    const state = empty();
    const goal = createGoal(state, goalDetails as never, context);
    const contribute = (amount: string, requestId: string, version = 0) =>
      changeGoal(state, {
        id: goal.id,
        change: {
          action: "contribute",
          version,
          requestId,
          date: "2026-11-01",
          amount,
          note: "",
        } as never,
      });
    const requestId = context.newId();
    contribute("100.01", requestId);
    contribute("100.01", requestId, 99);
    expect(state.goals[0]!.contributions).toHaveLength(1);
    expect(() => contribute("-100.02", context.newId())).toThrowError(
      expect.objectContaining({ code: "invalid" }),
    );
    contribute("-100.01", context.newId());
    expect(state.goals[0]!.contributions.map((c) => c.amount)).toEqual([
      "100.01",
      "-100.01",
    ]);
    expect(() =>
      changeGoal(state, {
        id: goal.id,
        change: { action: "status", version: 5, status: "completed" } as never,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: "conflict",
        subject: { collection: "planning.goals", id: goal.id },
      }),
    );
  });

  it("starts new terms from a date, closing the old series the day before", () => {
    const state = empty();
    const recurrence = createRecurrence(
      state,
      recurrenceDetails as never,
      context,
    );
    const next = changeRecurrence(
      state,
      {
        id: recurrence.id,
        change: {
          action: "changeFuture",
          version: 0,
          from: "2026-06-01",
          details: { ...recurrenceDetails, amount: "1600.00" },
        } as never,
      },
      context,
    );
    expect(state.recurrences[0]!.endDate).toBe("2026-05-31");
    expect(next).toMatchObject({ amount: "1600.00", startDate: "2026-06-01" });
  });

  it("links a payment to a single occurrence only", () => {
    const state = empty();
    const a = createRecurrence(state, recurrenceDetails as never, context);
    const b = createRecurrence(state, recurrenceDetails as never, context);
    const entry = { status: "posted", kind: "expense", accountId: "x" };
    const link = (id: string, date: string) =>
      changeRecurrence(
        state,
        {
          id,
          change: { action: "link", version: 0, date, entryId: "e1" } as never,
          entry,
        },
        context,
      );
    link(a.id, "2026-02-05");
    expect(() => link(b.id, "2026-02-05")).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
    expect(() => link(a.id, "2026-02-06")).toThrowError(
      expect.objectContaining({ code: "invalid" }),
    );
  });

  it("keeps one dismissal per suggestion, updating its signature", () => {
    const state = empty();
    dismissSuggestion(state, { key: "k", signature: "1" }, context);
    dismissSuggestion(state, { key: "k", signature: "2" }, context);
    expect(state.dismissals).toEqual([
      expect.objectContaining({ key: "k", signature: "2" }),
    ]);
  });

  it("moves money between envelopes without changing the total, to the cent", () => {
    const state = empty();
    const a = createEnvelope(state, { name: "A", categoryIds: [] }, context);
    const b = createEnvelope(state, { name: "B", categoryIds: [] }, context);
    changeEnvelope(state, {
      id: a.id,
      change: {
        action: "allocate",
        version: 0,
        month: "2026-11",
        amount: "100.00",
      } as never,
    });
    changeEnvelope(state, {
      id: a.id,
      change: {
        action: "move",
        version: 0,
        month: "2026-11",
        amount: "33.33",
        toId: b.id,
      } as never,
    });
    expect(state.envelopes.map((item) => item.allocations["2026-11"])).toEqual([
      "66.67",
      "33.33",
    ]);
    expect(() =>
      changeEnvelope(state, {
        id: a.id,
        change: {
          action: "move",
          version: 0,
          month: "2026-11",
          amount: "1.00",
          toId: a.id,
        } as never,
      }),
    ).toThrowError(expect.objectContaining({ code: "notFound" }));
  });
});

describe("planning read models", () => {
  it("drops links to removed movements without touching the stored state", () => {
    const state = empty();
    const recurrence = createRecurrence(
      state,
      recurrenceDetails as never,
      context,
    );
    recurrence.links = [
      { date: "2026-02-05", entryId: "kept" },
      { date: "2026-03-05", entryId: "removed" },
    ];
    const live = liveState(state, [{ id: "kept" }]);
    expect(live.recurrences[0]!.links).toEqual([
      { date: "2026-02-05", entryId: "kept" },
    ]);
    expect(state.recurrences[0]!.links).toHaveLength(2);
  });

  it("totals envelopes exactly and flags assigning more than there was", () => {
    const result = (assigned: string, spent: string, available: string) =>
      ({ carry: "0.00", assigned, spent, available }) as never;
    expect(
      envelopesTotals({
        toAssign: "-0.01",
        items: [
          { result: result("0.10", "0.05", "0.05") },
          { result: result("0.20", "0.30", "-0.10") },
        ],
      }),
    ).toEqual({
      assigned: "0.30",
      spent: "0.35",
      available: "-0.05",
      overAssigned: true,
    });
  });

  it("shows envelope progress as a whole percentage of carry plus assigned", () => {
    expect(
      envelopeProgress({
        carry: "10.00",
        assigned: "20.00",
        spent: "10.00",
        available: "20.00",
      } as never),
    ).toEqual({ over: false, exceeded: null, percent: 33 });
    expect(
      envelopeProgress({
        carry: "0.00",
        assigned: "0.00",
        spent: "5.00",
        available: "-5.00",
      } as never),
    ).toEqual({ over: true, exceeded: "5.00", percent: 100 });
    expect(
      envelopeProgress({
        carry: "0.00",
        assigned: "0.00",
        spent: "0.00",
        available: "0.00",
      } as never),
    ).toEqual({ over: false, exceeded: null, percent: 0 });
  });
});

describe("planning screens", () => {
  const sources = (): PlanningSources => {
    const state = empty();
    // The command records the series in the draft it receives.
    createRecurrence(
      state,
      {
        ...recurrenceDetails,
        accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
        startDate: "2026-11-30",
      } as never,
      context,
    );
    return {
      state,
      ledger: { entries: [], labels: [], rates: [] },
      accounts: [
        {
          id: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
          nickname: "Conta sintética",
          type: "checking",
          currency: "BRL",
          archived: false,
        },
      ],
      summaries: [],
      invoices: { cards: [], charges: [] },
      today: "2026-11-10",
    };
  };

  it("falls back to the current month when a screen's month does not parse", () => {
    expect(budgetsPage(sources(), { month: "2026-13" }).month).toBe("2026-11");
    expect(budgetsPage(sources(), { month: "2026-10" }).month).toBe("2026-10");
    expect(envelopesPage(sources(), { month: "x" }).month).toBe("2026-11");
    expect(() => budgetsOf(sources(), { month: "2026-13" })).toThrow();
  });

  it("shows the month grid with the week before it, and the default range otherwise", () => {
    const calendar = agendaPage(sources(), {
      view: "calendar",
      month: "2026-12",
    });
    expect([calendar.agenda.from, calendar.agenda.to]).toEqual([
      "2026-11-24",
      "2026-12-31",
    ]);
    expect(calendar.agenda.items.map((item) => item.date)).toEqual([
      "2026-11-30",
      "2026-12-30",
    ]);
    const list = agendaPage(sources(), {
      from: "2026-12-20",
      to: "2026-11-01",
    });
    expect([list.agenda.from, list.agenda.to]).toEqual([
      "2026-11-10",
      "2027-01-09",
    ]);
    expect(Object.keys(list.recurrences[0]!.recurrence)).not.toContain("links");
    expect(list.recurrences[0]!.recurrence.amount).toBe("1500.00");
  });

  it("keeps the summary when the projection cannot run and counts the agenda exactly", () => {
    const summary = planningSummaryPage(sources());
    expect(summary.projection).toEqual({
      projected: null,
      until: expect.any(String),
    });
    expect(summary.agenda.map((item) => [item.date, item.amount])).toEqual([
      ["2026-11-30", "1500.00"],
      ["2026-12-30", "1500.00"],
    ]);
    expect(summary.goals).toEqual({ totalReserved: "0.00", items: [] });
  });

  it("sizes a budget by its limit with the carry-over, and an exceeded one by its use", () => {
    expect(
      budgetShares({
        realized: "50.00",
        committed: "25.00",
        projected: "75.00",
        available: "125.00",
      }),
    ).toEqual({ realized: 25, committed: 12.5, limit: 100 });
    expect(
      budgetShares({
        realized: "300.00",
        committed: "100.00",
        projected: "400.00",
        available: "-200.00",
      }),
    ).toEqual({ realized: 75, committed: 25, limit: 50 });
  });

  it("puts what is over the limit first and then what is closest to it", () => {
    const item = (id: string, state: string, percent: number) => ({
      budget: { id },
      result: { state, percent },
    });
    const items = [
      item("calm", "ok", 10),
      item("close", "ok", 70),
      item("over", "over", 120),
      item("alert", "alert", 85),
    ];
    expect(
      byAttention({ items } as never).map(({ budget }) => budget.id),
    ).toEqual(["over", "alert", "close", "calm"]);
  });

  it("keeps in the path only what changes the balance, with its sign", () => {
    expect(
      projectionSteps({
        incomes: "100.00",
        expenses: "30.00",
        invoices: "0.00",
        pending: "-5.00",
        reserved: "0.00",
      } as never),
    ).toEqual([
      { key: "incomes", amount: "100.00" },
      { key: "expenses", amount: "-30.00" },
      { key: "pending", amount: "-5.00" },
    ]);
  });
});

describe("the groups of the limits", () => {
  const item = (id: string, state: "ok" | "alert" | "over") => ({
    id,
    result: { state },
  });
  it("puts only what passed the limit apart, keeping the order", () => {
    const groups = budgetGroups([
      item("a", "over"),
      item("b", "over"),
      item("c", "alert"),
      item("d", "ok"),
    ]);
    expect(
      groups.map(({ key, items }) => [key, items.map(({ id }) => id)]),
    ).toEqual([
      ["over", ["a", "b"]],
      ["within", ["c", "d"]],
    ]);
  });
  it("leaves out a group with nothing in it", () => {
    expect(budgetGroups([item("a", "ok")]).map(({ key }) => key)).toEqual([
      "within",
    ]);
    expect(budgetGroups([])).toEqual([]);
  });
});

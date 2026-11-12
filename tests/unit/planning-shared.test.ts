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
  envelopeProgress,
  envelopesTotals,
  liveState,
} from "@/modules/planning/read-models/planning";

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
    ).toEqual({ over: false, percent: 33 });
    expect(
      envelopeProgress({
        carry: "0.00",
        assigned: "0.00",
        spent: "5.00",
        available: "-5.00",
      } as never),
    ).toEqual({ over: true, percent: 100 });
    expect(
      envelopeProgress({
        carry: "0.00",
        assigned: "0.00",
        spent: "0.00",
        available: "0.00",
      } as never),
    ).toEqual({ over: false, percent: 0 });
  });
});

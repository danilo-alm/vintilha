import { describe, expect, it } from "vitest";
import { createRecurrence } from "@/modules/planning/commands/planning";
import type { PlanningState } from "@/modules/planning/domain/state";
import {
  planningSummaryPage,
  projectionPage,
  type PlanningSources,
} from "@/modules/planning/read-models/pages";

const checking = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const savings = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
const account = (id: string, type: "checking" | "savings") => ({
  id,
  nickname: `Conta ${type}`,
  institutionId: null,
  type,
  currency: "BRL",
  archived: false,
});

function sources(
  summaries: PlanningSources["summaries"] = [
    { accountId: checking, presentation: "5000.00" },
    { accountId: savings, presentation: "20000.00" },
  ],
): PlanningSources {
  const state: PlanningState = {
    budgets: [],
    goals: [],
    recurrences: [],
    scenarios: [],
    dismissals: [],
    envelopes: [],
  };
  createRecurrence(
    state,
    {
      name: "Aluguel sintético",
      kind: "expense",
      amount: "1500.00",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: "2026-11-30",
      endDate: null,
      accountId: checking,
      categoryId: null,
      active: true,
    } as never,
    { newId: () => "00000000-0000-4000-8000-000000000001" },
  );
  return {
    state,
    ledger: { entries: [], labels: [], rates: [] },
    accounts: [account(checking, "checking"), account(savings, "savings")],
    summaries,
    invoices: { cards: [], charges: [] },
    today: "2026-11-10",
  };
}

describe("the next 60 days on the projection", () => {
  it("follows only the accounts of daily use, to the exact amounts", () => {
    const { ahead } = projectionPage(sources());
    expect(ahead!.until).toBe("2027-01-09");
    expect(ahead!.steps.map(({ date, value }) => [date, value])).toEqual([
      ["2026-11-10", "5000.00"],
      ["2026-11-30", "3500.00"],
      ["2026-12-30", "2000.00"],
      ["2027-01-09", "2000.00"],
    ]);
  });

  it("does not change with the period or with the goals of the projection", () => {
    const usual = projectionPage(sources()).ahead;
    expect(projectionPage(sources(), { until: "2027-11-10" }).ahead).toEqual(
      usual,
    );
    expect(
      projectionPage(sources(), { deductReservations: "false" }).ahead,
    ).toEqual(usual);
  });

  it("is the same balance that the planning of the app draws", () => {
    expect(projectionPage(sources()).ahead).toEqual(
      planningSummaryPage(sources()).trail,
    );
  });

  it("is null without a balance of daily use, never a zero", () => {
    expect(projectionPage(sources([])).ahead).toBeNull();
    const saved = projectionPage({
      ...sources([{ accountId: savings, presentation: "20000.00" }]),
      accounts: [account(savings, "savings")],
    });
    expect(saved.ahead).toBeNull();
    expect(saved.view.projection.consolidated.balance).toBe("20000.00");
  });
});

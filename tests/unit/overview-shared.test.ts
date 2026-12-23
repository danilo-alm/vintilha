import { shareOfLargest } from "@/modules/transactions/domain/shares";
import { describe, expect, it } from "vitest";
import { change, monthPeriods } from "@/modules/overview/read-models/overview";

describe("overview read models", () => {
  it("compares a month in progress with the same days of the previous one", () => {
    expect(monthPeriods("2026-03-31")).toEqual({
      month: "2026-03",
      inProgress: true,
      period: { from: "2026-03-01", to: "2026-03-31" },
      // February has no 31st: the reference stops at its last day.
      reference: { from: "2026-02-01", to: "2026-02-28" },
    });
    expect(monthPeriods("2026-11-12", "2026-10")).toEqual({
      month: "2026-10",
      inProgress: false,
      period: { from: "2026-10-01", to: "2026-10-31" },
      reference: { from: "2026-09-01", to: "2026-09-30" },
    });
  });

  it("gives the change exactly and no percentage over a zero reference", () => {
    expect(change("110.00", "100.00")).toEqual({
      amount: "10.00",
      percent: "10.0",
    });
    expect(change("-50.00", "-100.00")).toEqual({
      amount: "50.00",
      percent: "50.0",
    });
    expect(change("0.01", "0.00")).toEqual({ amount: "0.01", percent: null });
    expect(change(undefined, "1.00")).toBeNull();
  });

  it("scales category bars to the largest one, and to nothing without spending", () => {
    const ratio = shareOfLargest([{ amount: "50.00" }, { amount: "200.00" }]);
    expect(ratio("200.00")).toBe(100);
    expect(ratio("50.00")).toBe(25);
    expect(shareOfLargest([{ amount: "0.00" }])("0.00")).toBe(0);
  });
});

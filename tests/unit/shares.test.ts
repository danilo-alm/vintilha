import { describe, expect, it } from "vitest";
import {
  budgetRowShares,
  sectionShares,
} from "@/modules/reports/domain/shares";
import type { ReportCell } from "@/modules/reports/domain/state";
import {
  cascade,
  flowShares,
  sharesOf,
} from "@/modules/transactions/domain/shares";

describe("shares of a bar", () => {
  it("splits a whole, and gives no size to what is absent or negative", () => {
    expect(sharesOf({ a: "75.00", b: "25.00" })).toEqual({ a: 75, b: 25 });
    expect(sharesOf({ a: "10.00", b: null, c: "-5.00" })).toEqual({
      a: 100,
      b: 0,
      c: 0,
    });
    expect(sharesOf({ a: "0.00", b: "0.00" })).toEqual({ a: 0, b: 0 });
  });

  it("leaves room in a larger whole and never goes past a smaller one", () => {
    expect(sharesOf({ used: "20.00" }, "80.00")).toEqual({ used: 25 });
    expect(sharesOf({ a: "90.00", b: "30.00" }, "60.00")).toEqual({
      a: 75,
      b: 25,
    });
  });

  it("puts income and expenses on one scale", () => {
    expect(flowShares({ income: "200.00", expense: "50.00" })).toEqual({
      income: 100,
      expense: 25,
    });
    expect(flowShares(null)).toBeNull();
  });
});

describe("path of a balance", () => {
  it("starts each step where the previous one ended", () => {
    const path = cascade("100.00", [
      { key: "in", amount: "100.00" },
      { key: "out", amount: "-150.00" },
    ]);
    expect(path.zero).toBe(0);
    expect(path.from).toEqual({ start: 0, width: 50 });
    expect(path.steps).toEqual([
      { key: "in", amount: "100.00", start: 50, width: 50 },
      { key: "out", amount: "-150.00", start: 25, width: 75 },
    ]);
    expect(path.to).toEqual({ start: 0, width: 25 });
  });

  it("keeps zero inside the drawing when the balance goes under it", () => {
    const path = cascade("50.00", [{ key: "out", amount: "-100.00" }]);
    expect(path.zero).toBe(50);
    expect(path.to).toEqual({ start: 0, width: 50 });
    expect(cascade("0.00", []).to).toEqual({ start: 0, width: 0 });
  });
});

describe("bars of a report", () => {
  const money = (value: string | null): ReportCell => ({
    kind: "money",
    value,
  });
  const text = (value: string): ReportCell => ({ kind: "text", value });
  it("compares the amounts of a section on one scale, and leaves the rest alone", () => {
    expect(
      sectionShares({
        key: "months",
        columns: ["month", "income", "expense"],
        rows: [
          [text("2026-10"), money("100.00"), money("50.00")],
          [text("2026-11"), money("25.00"), money(null)],
        ],
      }),
    ).toEqual([
      [null, 100, 50],
      [null, 25, null],
    ]);
    expect(
      sectionShares({
        key: "movements",
        columns: ["date", "amount"],
        rows: [[text("2026-10-01"), money("10.00")]],
      }),
    ).toEqual([[null, null]]);
  });
});

describe("budgets of a report", () => {
  const text = (value: string): ReportCell => ({ kind: "text", value });
  const money = (value: string | null): ReportCell => ({
    kind: "money",
    value,
  });
  const rows = (...items: ReportCell[][]) => ({
    key: "budgets",
    columns: ["budget", "limit", "realized", "committed", "available"],
    rows: items,
  });

  it("measures each row against its own limit, not against the largest row", () => {
    expect(
      budgetRowShares(
        rows(
          [
            text("Geral"),
            money("1000.00"),
            money("500.00"),
            money("100.00"),
            money("400.00"),
          ],
          [
            text("Lazer"),
            money("80.00"),
            money("20.00"),
            money("0.00"),
            money("60.00"),
          ],
        ),
      ),
    ).toEqual([
      { realized: 50, committed: 10, over: false, exceeded: null },
      { realized: 25, committed: 0, over: false, exceeded: null },
    ]);
  });

  it("fills the bar over the limit and counts what was carried over", () => {
    expect(
      budgetRowShares(
        rows(
          [
            text("Mercado"),
            money("100.00"),
            money("150.00"),
            money("0.00"),
            money("-50.00"),
          ],
          [
            text("Com sobra"),
            money("100.00"),
            money("100.00"),
            money("0.00"),
            money("100.00"),
          ],
          [
            text("Sem valor"),
            money("100.00"),
            money(null),
            money("0"),
            money("0"),
          ],
        ),
      ),
    ).toEqual([
      { realized: 100, committed: 0, over: true, exceeded: "50.00" },
      { realized: 50, committed: 0, over: false, exceeded: null },
      null,
    ]);
  });
});

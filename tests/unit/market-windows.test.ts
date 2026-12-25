import { describe, expect, it } from "vitest";
import {
  marketWindows,
  monthsBefore,
  quoteSourceLabel,
} from "@/modules/investments/components/market-windows";

// Synthetic session dates only; no price is involved in choosing a window.
const sessions = (...dates: string[]) => dates.map((date) => ({ date }));

describe("monthsBefore", () => {
  it.each([
    ["2026-11-04", 1, "2026-10-04"],
    ["2026-11-04", 3, "2026-08-04"],
    ["2026-01-15", 3, "2025-10-15"],
    ["2026-03-31", 1, "2026-02-28"],
    ["2028-05-31", 3, "2028-02-29"],
    ["2026-12-31", 1, "2026-11-30"],
  ])("%s minus %i month(s) is %s", (date, months, expected) => {
    expect(monthsBefore(date, months)).toBe(expected);
  });
});

describe("marketWindows", () => {
  it("offers nothing below two sessions", () => {
    expect(marketWindows([])).toEqual([]);
    expect(marketWindows(sessions("2026-11-04"))).toEqual([]);
  });

  it("counts back from the latest session, not from today", () => {
    const series = sessions(
      "2026-07-01",
      "2026-08-04",
      "2026-08-05",
      "2026-10-04",
      "2026-10-05",
      "2026-10-29",
      "2026-10-30",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
    );
    const windows = marketWindows(series);
    expect(windows.map((w) => w.range)).toEqual(["5d", "1m", "3m"]);
    const first = Object.fromEntries(
      windows.map((w) => [w.range, w.points[0]!.date]),
    );
    // Strictly after the cutoff: 04/10 and 04/08 themselves stay out.
    expect(first).toEqual({
      "5d": "2026-11-02",
      "1m": "2026-10-05",
      "3m": "2026-08-05",
    });
    expect(windows.every((w) => w.points.at(-1)!.date === "2026-11-04")).toBe(
      true,
    );
  });

  it("hides a window that would show the same sessions as a narrower one", () => {
    const month = sessions(
      "2026-10-20",
      "2026-10-26",
      "2026-10-29",
      "2026-10-30",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
    );
    expect(marketWindows(month).map((w) => w.range)).toEqual(["5d", "1m"]);
    const week = sessions("2026-11-02", "2026-11-03", "2026-11-04");
    expect(marketWindows(week).map((w) => w.range)).toEqual(["5d"]);
  });

  it("never stretches a short window across missing sessions", () => {
    const sparse = sessions(
      "2026-08-05",
      "2026-09-10",
      "2026-10-20",
      "2026-11-04",
    );
    const windows = marketWindows(sparse);
    expect(windows.map((w) => w.range)).toEqual(["1m", "3m"]);
    expect(windows[0]!.points).toHaveLength(2);
    expect(windows[1]!.points).toHaveLength(4);
  });
});

describe("quoteSourceLabel", () => {
  const names = {
    market: "Mercado (atrasado)",
    operation: "Operação",
    connection: "Instituição conectada",
  };
  it("names the reserved ids and keeps what the person typed", () => {
    expect(quoteSourceLabel("brapi", "brapi", names)).toBe(
      "Mercado (atrasado)",
    );
    expect(quoteSourceLabel("operation", "brapi", names)).toBe("Operação");
    expect(quoteSourceLabel("connection", "brapi", names)).toBe(
      "Instituição conectada",
    );
    expect(quoteSourceLabel("Nota da corretora", "brapi", names)).toBe(
      "Nota da corretora",
    );
  });

  it("does not take an empty source for the market's", () => {
    expect(quoteSourceLabel("", "", names)).toBe("");
  });

  it("names a stored market source when the provider is disabled or replaced", () => {
    expect(quoteSourceLabel("brapi", "none", names)).toBe(names.market);
    expect(quoteSourceLabel("new-source", "new-source", names)).toBe(
      names.market,
    );
  });
});

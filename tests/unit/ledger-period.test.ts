import { describe, expect, it } from "vitest";
import {
  inEveryDate,
  inMonth,
  ledgerFilters,
  ledgerHref,
  wholeMonth,
} from "@/modules/transactions/presentation/ledger-period";

const filters = (address: string) =>
  ledgerFilters(new URLSearchParams(address), "2028-02-10").toString();

describe("period of the movements", () => {
  it("opens on the current month, in a leap year too", () => {
    expect(filters("")).toBe("from=2028-02-01&to=2028-02-29");
    expect(filters("q=&kind=")).toContain("from=2028-02-01");
  });
  it("covers every date when asked, or when another filter says what to look for", () => {
    expect(filters("period=all")).toBe("");
    expect(filters("q=padaria")).toBe("q=padaria");
    expect(filters("from=2028-01-05")).toBe("from=2028-01-05");
  });
  it("recognizes a month only from end to end", () => {
    expect(wholeMonth("2026-12-01", "2026-12-31")).toBe("2026-12");
    expect(wholeMonth("2026-12-01", "2026-12-30")).toBeNull();
    expect(wholeMonth("2026-12-01", "2027-01-31")).toBeNull();
    expect(wholeMonth("2026-13-01", "2026-13-31")).toBeNull();
    expect(wholeMonth(null, null)).toBeNull();
  });
  it("keeps the other filters when the period changes", () => {
    const query = new URLSearchParams("kind=income&from=2026-11-01");
    expect(inMonth(query, "2026-12").toString()).toBe(
      "kind=income&from=2026-12-01&to=2026-12-31",
    );
    expect(inEveryDate(query).toString()).toBe("kind=income");
    expect(
      ledgerHref(inEveryDate(new URLSearchParams("from=2026-11-01"))),
    ).toBe("/app/transactions?period=all");
  });
});

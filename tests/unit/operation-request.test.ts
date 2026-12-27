import { describe, expect, it } from "vitest";
import { isUnknownNetWorth } from "@/modules/investments/domain/portfolio";
import {
  derivedUnitPrice,
  isUnitPrice,
  operationAnswers,
  operationRequestOf,
  operationRequestProblems,
  quoteOfOperation,
} from "@/modules/investments/read-models/asset-record-answers";

const assetId = "11111111-1111-4111-8111-111111111111";
const accountId = "22222222-2222-4222-8222-222222222222";
const start = { accountId, date: "2026-07-01" };
const typed = (patch: Record<string, string>) => ({
  ...operationAnswers(start),
  type: "buy",
  quantity: "10",
  ...patch,
});
const recorded = {
  assetId,
  ...start,
  type: "buy" as const,
  quantity: "10",
  unitPrice: "12.5",
  grossTotal: null,
  costs: "0.00",
  source: "manual" as const,
  note: "",
};

describe("operation request", () => {
  it("quotes the day only with a price that the person typed", () => {
    const suggested = operationRequestOf(typed({}), assetId, "31.2");
    expect(suggested).toMatchObject({ unitPrice: "31.2", recordQuote: false });
    expect(quoteOfOperation(suggested)).toBeNull();
    const own = operationRequestOf(
      typed({ unitPrice: "30,5" }),
      assetId,
      "31.2",
    );
    expect(own).toMatchObject({ unitPrice: "30.5", recordQuote: true });
    expect(quoteOfOperation(own)).toBe("30.5");
  });
  it("keeps the quote as it is while the price of a recorded operation stays", () => {
    const answers = operationAnswers(start, recorded);
    expect(
      operationRequestOf({ ...answers, note: "Nota" }, assetId, null, recorded)
        .recordQuote,
    ).toBe(false);
    expect(
      operationRequestOf(
        { ...answers, unitPrice: "12.51" },
        assetId,
        null,
        recorded,
      ).recordQuote,
    ).toBe(true);
  });
  it("derives the unit price of a total and refuses one that would be zero", () => {
    const answers = typed({ priceMode: "total", grossTotal: "100" });
    const details = operationRequestOf(answers, assetId, "31.2");
    expect(details).toMatchObject({ unitPrice: null, grossTotal: "100" });
    expect(Number(derivedUnitPrice(details))).toBe(10);
    expect(operationRequestProblems(details)).toEqual([]);
    const tiny = operationRequestOf(
      { ...answers, grossTotal: "0.01", quantity: "100000000" },
      assetId,
      null,
    );
    expect(operationRequestProblems(tiny)).toContain("grossTotal");
  });
  it("accepts prices of up to six places above zero", () => {
    expect(["0.000001", "10", "999999999999.5"].map(isUnitPrice)).toEqual([
      true,
      true,
      true,
    ]);
    expect(["0", "0.0000001", "", "1,5"].map(isUnitPrice)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

it("reads a zero built only from gaps as an unknown month", () => {
  expect(isUnknownNetWorth({ total: "0.00", limitations: ["noQuote"] })).toBe(
    true,
  );
  expect(isUnknownNetWorth({ total: "0.00", limitations: [] })).toBe(false);
  expect(isUnknownNetWorth({ total: "-5.00", limitations: ["noQuote"] })).toBe(
    false,
  );
});

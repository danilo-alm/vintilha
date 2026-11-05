import { describe, expect, it } from "vitest";
import { splitBalance } from "@/modules/transactions/presentation/split-balance";

const parts = (...amounts: string[]) => amounts.map((amount) => ({ amount }));

describe("splitBalance", () => {
  it("adds decimals exactly, where floating point would drift", () => {
    expect(splitBalance("0.30", parts("0.10", "0.20"))).toEqual({
      state: "closed",
      difference: "0.00",
      ready: true,
    });
  });
  it("accepts the decimal comma and reports what is missing or over", () => {
    expect(splitBalance("100,00", parts("33,33", "33,33"))).toMatchObject({
      state: "missing",
      difference: "33.34",
      ready: false,
    });
    expect(splitBalance("10", parts("7", "3.01"))).toMatchObject({
      state: "over",
      difference: "0.01",
    });
  });
  it("treats an empty part as not typed yet, not as closed", () => {
    expect(splitBalance("10", parts("10", ""))).toMatchObject({
      state: "closed",
      ready: false,
    });
    expect(splitBalance("10", parts("10", "0"))).toMatchObject({
      state: "closed",
      ready: false,
    });
  });
  it("does not compute over an invalid total or part", () => {
    expect(splitBalance("", parts("1", "2")).state).toBe("noTotal");
    expect(splitBalance("abc", parts("1", "2")).state).toBe("noTotal");
    expect(splitBalance("10", parts("1.234", "2")).state).toBe("invalidPart");
  });
  it("keeps precision at the largest accepted values", () => {
    expect(
      splitBalance("999999999999.99", parts("999999999999.98", "0.01")),
    ).toMatchObject({ state: "closed", ready: true });
  });
});

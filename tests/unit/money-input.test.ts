import { describe, expect, it } from "vitest";
import {
  deleteMoneyDigit,
  formatMoneyInput,
  moneyCaretFromRight,
  moneyFromDigits,
  normalizeMoneyValue,
  parseMoneyPaste,
} from "@/lib/money-input";

describe("cents-first monetary input", () => {
  it("enters 300 and 399 without typing a decimal separator", () => {
    for (const [digits, decimal] of [
      ["3", "0.03"],
      ["30", "0.30"],
      ["300", "3.00"],
      ["399", "3.99"],
    ] as const) {
      expect(moneyFromDigits(digits)).toBe(decimal);
    }
    expect(moneyFromDigits("0,033")).toBe("0.33");
    expect(moneyFromDigits("0,303")).toBe("3.03");
    expect(formatMoneyInput("3.99", "pt-BR")).toBe("3,99");
    expect(formatMoneyInput("3.99", "en")).toBe("3.99");
  });

  it("groups thousands while typing without changing the stored value", () => {
    expect(formatMoneyInput("999.99", "pt-BR")).toBe("999,99");
    expect(formatMoneyInput("1234567.89", "pt-BR")).toBe("1.234.567,89");
    expect(formatMoneyInput("-1234.56", "en")).toBe("-1,234.56");
    expect(moneyFromDigits("1.234,567")).toBe("12345.67");
    // Backspace right after a separator removes the digit before it.
    expect(deleteMoneyDigit("1.234,56", 2, 2, true)).toEqual({
      raw: ".234,56",
      position: 0,
    });
  });

  it("preserves empty, initial values, zero and financial precision", () => {
    expect(moneyFromDigits("")).toBe("");
    expect(moneyFromDigits("0")).toBe("0.00");
    expect(normalizeMoneyValue("300")).toBe("300.00");
    expect(normalizeMoneyValue("3,99")).toBe("3.99");
    expect(moneyFromDigits("900719925474099399")).toBe("9007199254740993.99");
    expect(formatMoneyInput("9007199254740993.99", "pt-BR")).toBe(
      "9.007.199.254.740.993,99",
    );
  });

  it("supports signed balances only when requested", () => {
    expect(moneyFromDigits("-399", true)).toBe("-3.99");
    expect(moneyFromDigits("-", true)).toBe("-");
    expect(moneyFromDigits("-399")).toBe("3.99");
    expect(formatMoneyInput("-300", "pt-BR")).toBe("-300,00");
  });

  it("preserves pasted decimal meaning in both locales and handles raw digits", () => {
    expect(parseMoneyPaste("399", "pt-BR")).toBe("3.99");
    expect(parseMoneyPaste("R$ 1.234,56", "pt-BR")).toBe("1234.56");
    expect(parseMoneyPaste("$1,234.56", "en")).toBe("1234.56");
    expect(parseMoneyPaste("1,234", "en")).toBe("1234.00");
    expect(parseMoneyPaste("3.99", "pt-BR")).toBe("3.99");
    expect(parseMoneyPaste("3,99", "en")).toBe("3.99");
    expect(parseMoneyPaste("-3,99", "pt-BR", true)).toBe("-3.99");
    // A value copied from the page carries the typographic minus.
    expect(parseMoneyPaste("\u2212R$ 3,99", "pt-BR", true)).toBe("-3.99");
    expect(parseMoneyPaste("-3,99", "pt-BR")).toBeNull();
    expect(parseMoneyPaste("3,999", "pt-BR")).toBeNull();
  });

  it("deletes digits across the fixed separator and respects selections", () => {
    expect(deleteMoneyDigit("3,99", 2, 2, true)).toEqual({
      raw: ",99",
      position: 0,
    });
    expect(deleteMoneyDigit("3,99", 1, 1, false)).toEqual({
      raw: "3,9",
      position: 2,
    });
    expect(deleteMoneyDigit("3,99", 0, 4, true)).toEqual({
      raw: "",
      position: 0,
    });
    expect(deleteMoneyDigit("0,00", 4, 4, true)).toEqual({
      raw: "",
      position: 0,
    });
    expect(deleteMoneyDigit("0,00", 0, 0, true)).toEqual({
      raw: "0,00",
      position: 0,
    });
    expect(moneyCaretFromRight("123,45", 2)).toBe(4);
    expect(moneyCaretFromRight("0,03", 0)).toBe(4);
  });
});

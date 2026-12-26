import { describe, expect, it } from "vitest";
import {
  editMoneyText,
  formatMoneyInput,
  moneyFromText,
  normalizeMoneyValue,
  parseMoneyPaste,
} from "@/lib/money-input";

/** Types one key at a time at the end of the text. */
const typed = (keys: string, locale = "pt-BR", allowNegative = false) =>
  [...keys].reduce(
    (text, data) =>
      editMoneyText(
        text,
        { raw: text + data, caret: text.length + 1, data },
        locale,
        allowNegative,
      ).text,
    "",
  );

describe("monetary input", () => {
  it("reads a whole number as whole units and opens the cents at the separator", () => {
    for (const [keys, text, value] of [
      ["3", "3", "3.00"],
      ["120", "120", "120.00"],
      ["8000", "8.000", "8000.00"],
      ["3,", "3,", "3.00"],
      ["3,5", "3,5", "3.50"],
      ["1234,567", "1.234,56", "1234.56"],
      [",5", "0,5", "0.50"],
      ["007", "7", "7.00"],
      ["0", "0", "0.00"],
      ["1,2,3", "1,23", "1.23"],
    ] as const) {
      expect(typed(keys)).toBe(text);
      expect(moneyFromText(typed(keys), "pt-BR")).toBe(value);
    }
  });

  it("takes either separator key in both languages", () => {
    expect(typed("1234.5")).toBe("1.234,5");
    expect(typed("1234,5", "en")).toBe("1,234.5");
    expect(moneyFromText("1,234.5", "en")).toBe("1234.50");
  });

  it("keeps values beyond the precision of a float", () => {
    expect(moneyFromText(typed("9007199254740993,99"), "pt-BR")).toBe(
      "9007199254740993.99",
    );
    expect(formatMoneyInput("9007199254740993.99", "pt-BR")).toBe(
      "9.007.199.254.740.993,99",
    );
  });

  it("supports the sign only when requested", () => {
    expect(typed("-3,99", "pt-BR", true)).toBe("-3,99");
    expect(typed("3-", "pt-BR", true)).toBe("-3");
    expect(typed("3--", "pt-BR", true)).toBe("3");
    expect(moneyFromText(typed("-", "pt-BR", true), "pt-BR")).toBe("-");
    expect(typed("-3")).toBe("3");
    expect(formatMoneyInput("-300", "pt-BR")).toBe("-300,00");
  });

  it("deletes the digit beside a thousands separator", () => {
    expect(
      editMoneyText(
        "1.234",
        { raw: "1234", caret: 1, inputType: "deleteContentBackward" },
        "pt-BR",
      ),
    ).toEqual({ text: "234", caret: 0 });
    expect(
      editMoneyText(
        "1.234",
        { raw: "1234", caret: 1, inputType: "deleteContentForward" },
        "pt-BR",
      ),
    ).toEqual({ text: "134", caret: 1 });
  });

  it("keeps the caret after the same digit when groups move", () => {
    expect(
      editMoneyText("1.234", { raw: "19.234", caret: 2, data: "9" }, "pt-BR"),
    ).toEqual({ text: "19.234", caret: 2 });
    expect(
      editMoneyText("234", { raw: "2934", caret: 2, data: "9" }, "pt-BR"),
    ).toEqual({ text: "2.934", caret: 3 });
  });

  it("completes stored values", () => {
    expect(normalizeMoneyValue("300")).toBe("300.00");
    expect(normalizeMoneyValue("3,99")).toBe("3.99");
    expect(formatMoneyInput("1234567.89", "pt-BR")).toBe("1.234.567,89");
    expect(formatMoneyInput("-1234.56", "en")).toBe("-1,234.56");
  });

  it("preserves pasted meaning in both locales", () => {
    expect(parseMoneyPaste("399", "pt-BR")).toBe("399.00");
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
});

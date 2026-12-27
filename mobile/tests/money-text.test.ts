import { describe, expect, it } from "vitest";
import { resumedMoney, typedMoney } from "~/forms/money-text";

/** Each key goes at the end of what the field shows, as on the phone. */
const type = (keys: string, start = "") =>
  [...keys].reduce(
    (shown, key) => typedMoney(shown, shown + key, "pt-BR"),
    start,
  );

describe("typedMoney", () => {
  it.each([
    ["10,00", "10,00"],
    ["12", "12"],
    ["12345,67", "12.345,67"],
    ["1.5", "1,5"],
    [",5", "0,5"],
  ])("types %s as %s", (keys, shown) => {
    expect(type(keys)).toBe(shown);
  });

  it("starts over when a key replaces the selected amount", () => {
    expect(type("0,00", typedMoney("1,00", "1", "pt-BR"))).toBe("10,00");
    expect(typedMoney("12.345,67", "5", "pt-BR")).toBe("5");
  });

  it("deletes the digit beside the thousands separator", () => {
    expect(typedMoney("1.234", "1.23", "pt-BR")).toBe("123");
  });

  it("keeps the meaning of a pasted amount", () => {
    expect(typedMoney("", "R$ 1.234,5", "pt-BR")).toBe("1.234,50");
    expect(typedMoney("", "1,234.50", "en")).toBe("1,234.50");
  });

  it("goes on with the number when the person comes back to the field", () => {
    expect(type("0", resumedMoney("1,00", "pt-BR"))).toBe("10");
    expect(resumedMoney("1.234,00", "pt-BR")).toBe("1.234");
    expect(resumedMoney("10,50", "pt-BR")).toBe("10,50");
    expect(resumedMoney("", "pt-BR")).toBe("");
  });
});

import { expect, it } from "vitest";
import { freeName } from "@/modules/common/domain/free-name";

it("suggests the first name nobody uses, and a number when all are taken", () => {
  const names = ["Conta Banco", "Conta Banco, Poupança"];
  expect(freeName(names, [])).toBe("Conta Banco");
  expect(freeName(names, ["conta banco "])).toBe("Conta Banco, Poupança");
  expect(freeName(names, names)).toBe("Conta Banco, Poupança 2");
  expect(freeName(["Cartão"], ["Cartão", "Cartão 2"])).toBe("Cartão 3");
  expect(freeName([], ["Cartão"])).toBe("");
});

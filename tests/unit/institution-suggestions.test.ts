import { describe, expect, it } from "vitest";
import {
  institutionsForCard,
  institutionsInUse,
  mostUsedInstitutions,
  searchInstitutions,
} from "@/modules/institutions/suggestions";

const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);
const account = (institutionId: string | null, archived = false) => ({
  institutionId,
  archived,
});
const ranking = ["caixa", "nubank", "bradesco", "itau", "bb", "mercado-pago"];

describe("suggested banks", () => {
  it("keeps the order of the Banco Central ranking", () => {
    expect(ids(mostUsedInstitutions)).toEqual(ranking);
  });
  it("lists the banks of the active accounts once, in alphabetical order", () => {
    expect(
      ids(
        institutionsInUse([
          account("xp"),
          account("caixa"),
          account("xp"),
          account("inter", true),
          account(null),
          account("fora-do-catalogo"),
        ]),
      ),
    ).toEqual(["caixa", "xp"]);
  });
  it("falls back to the most used when no active account has a bank", () => {
    expect(ids(institutionsForCard([]))).toEqual(ranking);
    expect(
      ids(institutionsForCard([account(null), account("inter", true)])),
    ).toEqual(ranking);
    expect(ids(institutionsForCard([account("safra")]))).toEqual(["safra"]);
  });
});

describe("searching a bank", () => {
  it.each([
    ["itau", ["itau"]],
    ["ITAÚ", ["itau"]],
    ["itaú unibanco", ["itau"]],
    ["bb", ["bb"]],
    ["bnb", ["bnb"]],
    ["nordeste", ["bnb"]],
    ["caixa", ["caixa"]],
    ["caixa economica", ["caixa"]],
    ["cef", ["caixa"]],
    ["banco", ["bb", "bnb"]],
    ["banco inter", ["inter"]],
    ["mercadopago", ["mercado-pago"]],
    ["pic pay", ["picpay"]],
    ["  nu ", ["nubank"]],
    ["s", ["safra", "santander", "sicoob", "sicredi"]],
    ["banco sintético", []],
    ["!", []],
  ])("%s", (typed, expected) => {
    expect(ids(searchInstitutions(typed))).toEqual(expected);
  });
});

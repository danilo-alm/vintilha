import { describe, expect, it } from "vitest";
import { institutions } from "@/modules/institutions/catalog";
import {
  institutionNamed,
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

describe("bank stated by a longer name", () => {
  it.each([
    ["Banco Inter S.A.", "inter"],
    ["NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO", "nubank"],
    ["Conta Nubank · Nu Pagamentos S.A.", "nubank"],
    ["ITAU UNIBANCO S.A.", "itau"],
    ["Banco C6 S.A.", "c6"],
    ["Caixa Econômica Federal", "caixa"],
    ["XP Investimentos CCTVM S.A.", "xp"],
    ["PagSeguro Internet Instituição de Pagamento", "pagbank"],
  ])("recognizes %s", (text, id) => {
    expect(institutionNamed(text)?.id).toBe(id);
  });
  it("recognizes every bank of the catalog by its own name", () => {
    for (const { id, name } of institutions)
      expect(institutionNamed(`${name} S.A.`)?.id).toBe(id);
  });
  it.each(["", "Banco Sintético", "Internacional", "Conta Inter e Neon"])(
    "guesses nothing from %j",
    (text) => {
      expect(institutionNamed(text)).toBeNull();
    },
  );
});

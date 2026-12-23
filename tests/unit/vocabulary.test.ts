import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { accountTypes } from "@/modules/accounts/domain/account";
import { accountTypeIcon } from "@/modules/accounts/components/account-type-icon";
import { suggestedLabelIcon } from "@/modules/transactions/domain/label-icon";
import { starterLabels } from "@/modules/transactions/domain/starter-labels";

/** Areas a customer uses; administration and the API reference have their own readers. */
const internal = new Set([
  "ApiDocs",
  "Admin",
  "Administration",
  "Modules",
  "ProvisioningCli",
]);
const texts = (catalog: object) =>
  Object.entries(catalog)
    .filter(([area]) => !internal.has(area))
    .flatMap(([area, value]) => flat(area, value));
const flat = (key: string, value: unknown): [string, string][] =>
  typeof value === "string"
    ? [[key, value]]
    : Object.entries(value as object).flatMap(([name, item]) =>
        flat(`${key}.${name}`, item),
      );
const using = (catalog: object, words: RegExp) =>
  texts(catalog).filter(([, text]) => words.test(text));

describe("one name for each thing (docs/interface-i18n.md)", () => {
  it("calls a transaction by one noun in Portuguese", () => {
    expect(using(pt, /movimentaç|movimentos?\b/iu)).toEqual([]);
  });
  it("calls it by one noun in English", () => {
    expect(using(en, /\b(movements?|entry|entries)\b/iu)).toEqual([]);
  });
  it("keeps the system's own words away from the customer", () => {
    expect(
      using(
        pt,
        /\bnatureza\b|sandbox|sintétic|movimento de caixa|em construção|recorte/iu,
      ),
    ).toEqual([]);
    expect(
      using(en, /(?<!\{)\bnature\b|sandbox|synthetic|cash movement|informed/iu),
    ).toEqual([]);
  });
});

describe("one picture for each thing", () => {
  it("gives every starter category its own icon", () => {
    const icons = starterLabels("pt-BR").map(({ icon }) => icon);
    expect(new Set(icons).size).toBe(icons.length);
    // The state "no category" and the free choice "other" are not starter categories.
    expect(icons).not.toContain("other");
  });
  it("gives every account type its own icon", () => {
    expect(
      new Set(accountTypes.map((type) => accountTypeIcon[type])).size,
    ).toBe(accountTypes.length);
  });
});

describe("the icon a category name suggests", () => {
  it("tells the usual categories apart, in both languages", () => {
    for (const locale of ["pt-BR", "en"] as const)
      for (const { name, icon } of starterLabels(locale))
        expect([name, suggestedLabelIcon(name)]).toEqual([name, icon]);
    expect(suggestedLabelIcon("Trabalhos extras")).toBe("extras");
    expect(suggestedLabelIcon("SAÚDE e bem-estar")).toBe("health");
    expect(suggestedLabelIcon("Zzz")).toBeNull();
  });
  it("prefers a fitting icon no other category uses, and never one that does not fit", () => {
    expect(suggestedLabelIcon("Padaria")).toBe("bread");
    expect(suggestedLabelIcon("Padaria", new Set(["bread"]))).toBe("groceries");
    expect(
      suggestedLabelIcon("Padaria", new Set(["bread", "groceries", "food"])),
    ).toBe("bread");
  });
  it.each([
    ["Academia", "dumbbell"],
    ["Farmácia", "pill"],
    ["Plano de saúde", "health"],
    ["Seguro do carro", "shield"],
    ["Conta de luz", "bolt"],
    ["Bebê", "baby-carriage"],
    ["Gasolina", "gas-station"],
    ["Coffee", "coffee"],
    ["Home bills", "utilities"],
  ])("draws the thing itself when the name says it: %s", (name, icon) => {
    expect(suggestedLabelIcon(name)).toBe(icon);
  });
});

describe("agreement in gender and number", () => {
  it("names one record in the singular", () => {
    expect(pt.LedgerFlow.kindOne_expense).toBe("Despesa");
    expect(pt.LedgerFlow.kindOne_income).toBe("Receita");
  });
  it("says that there is no account, category or brand in the feminine", () => {
    for (const none of [pt.Cards.none, pt.Planning.none, pt.Investments.none])
      expect(none).toBe("Nenhuma");
  });
  it("calls what is owed on a card by one term on the home page in English", () => {
    const home = flat("OverviewExtras", en.OverviewExtras).filter(
      ([, text]) => /statement/iu.test(text) && !/bank statement/iu.test(text),
    );
    expect(home).toEqual([]);
  });
});

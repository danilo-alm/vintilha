import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { catalogShapes } from "@/components/icons/catalog-shapes";
import { labelSchema } from "@/modules/transactions/contracts/validation";
import { labelIconCatalog } from "@/modules/transactions/domain/label-icon-catalog";
import {
  labelIconKeys,
  searchLabelIcons,
  type LabelIconKey,
} from "@/modules/transactions/domain/label-icon";

const names = { "pt-BR": pt.LedgerFlow, en: en.LedgerFlow };
const nameIn = (locale: keyof typeof names) => (icon: LabelIconKey) =>
  names[locale][`icon_${icon}`];
const found = (query: string, locale: keyof typeof names = "pt-BR") =>
  searchLabelIcons(query, nameIn(locale)).flatMap(({ icons }) => icons);

describe("the icon catalog of categories and tags", () => {
  it("offers each id once and leaves no drawing out", () => {
    expect(new Set(labelIconKeys).size).toBe(labelIconKeys.length);
    const [main, ...others] = labelIconCatalog;
    expect(main.group).toBe("main");
    expect(
      others.flatMap(({ icons }) => icons.map(([icon]) => icon)).sort(),
    ).toEqual(Object.keys(catalogShapes).sort());
  });
  it.each(["pt-BR", "en"] as const)(
    "gives every icon its own name in %s",
    (locale) => {
      const all = labelIconKeys.map(nameIn(locale));
      expect(all.every(Boolean)).toBe(true);
      expect(all.filter((name, index) => all.indexOf(name) !== index)).toEqual(
        [],
      );
    },
  );
  it("is what the API accepts", () => {
    const label = { name: "Academia", type: "category", parentId: null };
    expect(labelSchema.safeParse({ ...label, icon: "dumbbell" }).success).toBe(
      true,
    );
    expect(labelSchema.safeParse({ ...label, icon: "unknown" }).success).toBe(
      false,
    );
  });
});

describe("searching icons", () => {
  it("shows everything, in groups, until something is typed", () => {
    expect(found("  ")).toEqual(labelIconKeys);
    expect(searchLabelIcons("", nameIn("en"))[0]!.group).toBe("main");
  });
  it("ignores accents and case, and accepts either language", () => {
    expect(found("CAFE")).toContain("coffee");
    expect(found("coffee")).toContain("coffee");
    expect(found("cachorro", "en")).toContain("dog");
  });
  it("asks for every word typed, from its start", () => {
    expect(found("carrinho bebe")).toEqual(["baby-carriage"]);
    expect(found("achorro")).toEqual([]);
  });
});

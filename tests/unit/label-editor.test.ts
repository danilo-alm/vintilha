import { describe, expect, it } from "vitest";
import type { Label } from "@/modules/transactions/domain/ledger";
import {
  editorIcon,
  labelDetailsOf,
  labelWithIcon,
  parentChoices,
  searchLabels,
} from "@/modules/transactions/read-models/label-editor";
import { settlementAmount } from "@/modules/sharing/read-models/sharing-answers";

const label = (id: string, name: string, more: Partial<Label> = {}): Label =>
  ({
    id,
    name,
    type: "category",
    parentId: null,
    icon: "other",
    version: 1,
    ...more,
  }) as Label;
const labels = [
  label("home", "Casa", { icon: "home" }),
  label("bills", "Energia", { parentId: "home" }),
  label("deep", "Taxas", { parentId: "bills" }),
  label("food", "Alimentação"),
  label("trip", "Férias", { type: "tag", icon: "tag" }),
];
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe("label editor", () => {
  it("finds a label by its name or by what holds it, without accents", () => {
    expect(ids(searchLabels(labels, "category", "casa", "pt-BR"))).toEqual([
      "home",
      "bills",
    ]);
    expect(
      ids(searchLabels(labels, "category", "ALIMENTACAO", "pt-BR")),
    ).toEqual(["food"]);
    expect(ids(searchLabels(labels, "tag", " ", "pt-BR"))).toEqual(["trip"]);
  });
  it("never offers a category or its descendants as its parent", () => {
    expect(ids(parentChoices(labels, "home"))).toEqual(["food"]);
    expect(ids(parentChoices(labels))).toEqual([
      "food",
      "home",
      "bills",
      "deep",
    ]);
  });
  it("keeps the chosen icon and falls back to the default of the type", () => {
    expect(editorIcon(labels, "category", "qwxz", null)).toBe("other");
    expect(editorIcon(labels, "category", "qwxz", "health")).toBe("health");
    expect(editorIcon(labels, "tag", "Seguro", null)).toBe("tag");
  });
  it("says which other category shows the same icon", () => {
    expect(labelWithIcon(labels, "category", "home")?.id).toBe("home");
    expect(labelWithIcon(labels, "category", "home", "home")).toBeUndefined();
    expect(labelWithIcon(labels, "category", "other")).toBeUndefined();
    expect(labelWithIcon(labels, "tag", "home")).toBeUndefined();
  });
  it("sends a trimmed name and no parent for a tag", () => {
    const answers = {
      name: " Viagem ",
      icon: "tag",
      parentId: "home",
    } as const;
    expect(labelDetailsOf("tag", answers)).toMatchObject({
      name: "Viagem",
      parentId: null,
    });
    expect(labelDetailsOf("category", answers).parentId).toBe("home");
  });
});

describe("settlement amount", () => {
  it.each([
    ["10,50", "10.50"],
    ["100.00", "100.00"],
  ])("accepts %s up to what is open", (typed, sent) =>
    expect(settlementAmount(typed, "100.00")).toBe(sent),
  );
  it.each(["", "0", "0.00", "-1", "100.01", "1.234", "abc"])(
    "refuses %j",
    (typed) => expect(settlementAmount(typed, "100.00")).toBeNull(),
  );
});

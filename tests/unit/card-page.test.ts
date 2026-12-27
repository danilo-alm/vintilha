import { describe, expect, it } from "vitest";
import {
  categoryChoices,
  correctableKinds,
  installmentGroupsOf,
  invoiceMoment,
  statementsWithContent,
  usualColumns,
} from "@/modules/cards/read-models/card-page";
import { statementOfToday } from "@/modules/cards/read-models/card-answers";
import { chargeKinds } from "@/modules/cards/domain/card";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";

const today = "2026-09-15";

describe("what the page of a card offers", () => {
  it("keeps the statements with something in them and the one of today", () => {
    const empty = { items: [], payments: [] };
    expect(
      statementsWithContent(
        [
          { cycle: "2026-06", ...empty },
          { cycle: "2026-07", items: [{}], payments: [] },
          { cycle: "2026-08", items: [], payments: [{}] },
          { cycle: "2026-09", ...empty },
          { cycle: "2026-10", ...empty },
        ],
        "2026-09",
      ).map(({ cycle }) => cycle),
    ).toEqual(["2026-07", "2026-08", "2026-09"]);
  });

  it("asks for payment only of what is owed, and finances only a closed statement", () => {
    const moment = (
      status: Parameters<typeof invoiceMoment>[0]["status"],
      due: string,
      outstanding: string,
      archived = false,
    ) => invoiceMoment({ status, due, outstanding }, { today, archived });
    expect(moment("overdue", "2026-09-14", "0.01")).toEqual({
      owed: true,
      late: true,
      dueToday: false,
      canPay: true,
      canFinance: true,
    });
    expect(moment("closed", today, "10.00")).toMatchObject({
      late: false,
      dueToday: true,
    });
    expect(moment("open", today, "10.00")).toMatchObject({
      dueToday: false,
      canPay: true,
      canFinance: false,
    });
    expect(moment("future", "2026-11-10", "10.00").canPay).toBe(false);
    expect(moment("closed", today, "10.00", true).canFinance).toBe(false);
    // Paid, or paid in excess: nothing is late.
    for (const outstanding of ["0.00", "-5.00"])
      expect(moment("paid", "2026-09-01", outstanding)).toMatchObject({
        owed: false,
        late: false,
        canPay: false,
      });
  });

  it("uses the short legend only while it is true for each column", () => {
    const open = { cycle: "2026-09", status: "open" as const };
    const future = { cycle: "2026-10", status: "future" as const };
    const before = (status: "paid" | "overdue") => [
      { cycle: "2026-08", status },
      open,
      future,
    ];
    expect(usualColumns(open, before("paid"))).toBe(true);
    expect(usualColumns(open, before("overdue"))).toBe(false);
    expect(usualColumns(future, before("paid"))).toBe(false);
  });

  it("filters by the categories in sight, a parent for its children, and the chosen one", () => {
    const categories = [
      { id: "home", name: "Casa", parentId: null },
      { id: "power", name: "Luz", parentId: "home" },
      { id: "fun", name: "Lazer", parentId: null },
    ];
    const choices = (inStatement: (string | null)[], chosen = "") =>
      categoryChoices(
        { charges: [], categories, inStatement },
        chosen,
        "Sem categoria",
      ).map(({ id }) => id);
    expect(choices(["power"])).toEqual(["home", "power"]);
    expect(choices([null])).toEqual([uncategorizedCategory]);
    expect(choices(["power"], "fun")).toContain("fun");
  });

  it("orders the installments of a purchase and counts the missing ones", () => {
    const charge = (
      id: string,
      installmentNumber: number,
      planGroupId: string | null = null,
      planLink: "inferred" | "user" | null = null,
    ) => ({ id, installmentNumber, installments: 3, planGroupId, planLink });
    const { offered, known } = installmentGroupsOf(
      [
        charge("b", 2),
        charge("a", 1),
        charge("d", 3, "group", "user"),
        charge("c", 1, "group", "user"),
        charge("e", 2, "auto", "inferred"),
      ] as Parameters<typeof installmentGroupsOf>[0],
      [
        {
          chargeIds: ["b", "a"],
          merchant: "Loja fictícia",
          of: 3,
          numbers: [2, 1],
          refused: false,
        },
        {
          chargeIds: ["x"],
          merchant: "Outra loja fictícia",
          of: 3,
          numbers: [1],
          refused: true,
        },
      ],
    );
    expect(offered).toMatchObject([
      { chargeIds: ["b", "a"], of: 3, missing: 1, link: "Inferred" },
    ]);
    expect(offered[0]!.members.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(
      known.map(({ groupId, missing, link }) => [groupId, missing, link]),
    ).toEqual([
      ["group", 1, "Linked"],
      ["auto", 2, "Automatic"],
    ]);
  });

  it("never turns a purchase into a refund, nor changes the kind of a refunded one", () => {
    expect(correctableKinds({ kind: "refund" }, null)).toEqual(["refund"]);
    const others = chargeKinds.filter((kind) => kind !== "refund");
    expect(correctableKinds({ kind: "purchase" }, "0.00")).toEqual(others);
    expect(correctableKinds({ kind: "purchase" }, "0.01")).toEqual([
      "purchase",
    ]);
  });

  it("says when a purchase of today is due once both days are days", () => {
    expect(
      statementOfToday({ closingDay: "20", dueDay: "28" }, today),
    ).toMatchObject({ closing: "2026-09-20", due: "2026-09-28" });
    for (const closingDay of ["", "0", "32", "1a"])
      expect(statementOfToday({ closingDay, dueDay: "28" }, today)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { Charge, Invoice } from "@/modules/cards/domain/card";
import { cardOverview, dueInvoices } from "@/modules/cards/read-models/cards";
import {
  categoryLines,
  chargeProgress,
  invoicePage,
  searchCard,
  shownInvoices,
} from "@/modules/cards/read-models/invoice-page";

const item = (chargeId: string, amount: string, patch: object = {}) =>
  ({
    chargeId,
    kind: "purchase",
    cycle: "2026-12",
    date: "2026-12-04",
    description: chargeId,
    amount,
    number: 1,
    of: 1,
    planned: true,
    ...patch,
  }) as Invoice["items"][number];
const month = (at: number) =>
  new Date(Date.UTC(2026, at, 1)).toISOString().slice(0, 7);
const invoice = (cycle: string, patch: object = {}) => ({
  cycle,
  status: "future" as Invoice["status"],
  opening: `${cycle}-01`,
  closing: `${cycle}-28`,
  due: `${cycle}-28`,
  total: "0.00",
  items: [] as Invoice["items"],
  ...patch,
});
const charge = (id: string, categoryId: string | null, patch: object = {}) =>
  ({
    id,
    kind: "purchase",
    categoryId,
    date: "2026-12-04",
    merchant: "",
    description: id,
    amount: "10.00",
    installments: 1,
    installmentNumber: null,
    firstCycle: "2026-12",
    planGroupId: null,
    ...patch,
  }) as Charge;

describe("one statement of a card", () => {
  const items = [
    item("mercado", "100.10", { date: "2026-12-04" }),
    item("jantar", "50.20", { date: "2026-12-20" }),
    item("notebook", "649.00", { number: 5, of: 10 }),
    item("geladeira", "700.00", { number: 2, of: 6 }),
    item("estorno", "-20.00", { kind: "refund", date: "2026-12-21" }),
    item("divida", "30.00", { kind: "revolving", date: null, of: 3 }),
  ];
  const charges = [
    charge("mercado", "food"),
    charge("jantar", null),
    charge("notebook", "work"),
    charge("geladeira", null),
    charge("estorno", "food", { kind: "refund" }),
  ];
  const input = {
    invoices: [invoice("2026-12", { status: "open", items })],
    charges,
    current: "2026-12",
  };
  it("splits purchases from installments, and the two add up to the total", () => {
    const page = invoicePage(input, {});
    expect(page.purchases.map(({ chargeId }) => chargeId)).toEqual([
      "estorno",
      "jantar",
      "mercado",
      "divida",
    ]);
    expect(page.installments.map(({ chargeId }) => chargeId)).toEqual([
      "geladeira",
      "notebook",
    ]);
    expect(page.purchasesTotal).toBe("160.30");
    expect(page.installmentsTotal).toBe("1349.00");
  });
  it("writes what leaves as negative and a refund as positive", () => {
    const values = Object.fromEntries(
      invoicePage(input, {}).purchases.map((line) => [
        line.chargeId,
        line.value,
      ]),
    );
    expect(values).toMatchObject({ mercado: "-100.10", estorno: "20.00" });
  });
  it("filters the purchases and their total, leaving the installments whole", () => {
    const page = invoicePage(input, { categoryId: "food" });
    expect(page.purchasesTotal).toBe("80.10");
    expect(page.installments).toHaveLength(2);
    expect(page.categoryIds).toEqual(["food", null]);
  });
  it("opens on the current statement when the address asks for one that does not exist", () => {
    expect(invoicePage(input, { cycle: "2020-01" }).invoice?.cycle).toBe(
      "2026-12",
    );
    expect(
      invoicePage({ invoices: [], charges: [], current: null }, {}),
    ).toMatchObject({ invoice: null, columns: [], purchasesTotal: "0.00" });
  });
  it("draws a year around the current statement and goes on from the edge", () => {
    const many = Array.from({ length: 24 }, (_, at) => invoice(month(at)));
    const cycles = (cycle?: string) =>
      invoicePage(
        { invoices: many, charges: [], current: "2026-12" },
        { cycle },
      ).columns.map((column) => column.cycle);
    expect(cycles()).toHaveLength(shownInvoices);
    expect(cycles()[0]).toBe("2026-06");
    expect(cycles("2027-01")).toEqual(cycles());
    expect(cycles("2027-05")).not.toEqual(cycles());
    expect(cycles("2027-05")).toContain("2027-05");
    expect(cycles("2027-12")).toHaveLength(shownInvoices);
  });
});

describe("search in a card", () => {
  const charges = [
    charge("a", "food", { description: "Doceria Sintética" }),
    charge("b", null, {
      description: "DOCERIA SINTETICA",
      date: "2026-11-04",
      amount: "15.50",
      firstCycle: "2026-11",
    }),
    charge("c", null, {
      description: "Notebook",
      merchant: "Loja Azul",
      amount: "100.00",
      installments: 3,
      firstCycle: "2026-11",
    }),
    charge("d", null, {
      kind: "refund",
      description: "Doceria sintética",
      amount: "4.00",
      date: "2026-10-01",
    }),
    charge("e", null, { description: "Doceria paga", settlement: true }),
  ];
  const statement = {
    items: [
      item("a", "10.00"),
      item("c", "33.33", { number: 2, of: 3 }),
      item("divida", "30.00", { kind: "revolving", description: "Doceria" }),
    ],
  };
  const find = (typed: string) => {
    const { statement: here, all } = searchCard(
      {
        charges,
        invoice: statement,
        categories: [{ id: "food", name: "Alimentação" }],
      },
      typed,
    );
    const seen = ({ lines, total }: typeof all) => [
      lines.map(({ chargeId }) => chargeId).join(""),
      total,
    ];
    return { here: seen(here), all: seen(all) };
  };
  it("ignores accents and case, and takes refunds from the total", () => {
    expect(find("doceria sint")).toEqual({
      here: ["a", "10.00"],
      all: ["abd", "21.50"],
    });
  });
  it("finds by merchant, category and amount, with an installment by its own value", () => {
    expect(find("azul")).toEqual({
      here: ["c", "33.33"],
      all: ["c", "100.00"],
    });
    expect(find("alimentacao").all).toEqual(["a", "10.00"]);
    expect(find("15,5").all).toEqual(["b", "15.50"]);
    expect(find("33,33").all).toEqual(["c", "100.00"]);
  });
  it("adds up to zero when nothing matches", () => {
    expect(find("inexistente")).toEqual({
      here: ["", "0.00"],
      all: ["", "0.00"],
    });
  });
});

it("lists a category across every statement, with the sign of each line", () => {
  expect(
    categoryLines(
      [
        charge("a", "food"),
        charge("b", null),
        charge("c", "food", { kind: "refund" }),
        charge("d", "bakery"),
      ],
      "food",
      [
        { id: "food", parentId: null },
        { id: "bakery", parentId: "food" },
      ],
    ).map(({ chargeId, value }) => [chargeId, value]),
  ).toEqual([
    ["a", "-10.00"],
    ["c", "10.00"],
    ["d", "-10.00"],
  ]);
});

describe("where a purchase in installments stands", () => {
  const items = ["2026-10", "2026-11", "2026-12"].map((cycle, at) => ({
    cycle,
    amount: "33.34",
    number: at + 1,
  }));
  it("points to the first one not fully paid, and adds what comes after it", () => {
    expect(
      chargeProgress(items, [
        { cycle: "2026-10", status: "paid", due: "2026-10-17" },
        { cycle: "2026-11", status: "partial", due: "2026-11-17" },
      ]),
    ).toMatchObject({
      current: 2,
      due: "2026-11-17",
      amount: "33.34",
      after: "33.34",
      items: [{ state: "done" }, { state: "today" }, { state: "plan" }],
    });
  });
  it("has nothing left when every statement was paid", () => {
    expect(
      chargeProgress(
        items,
        items.map(({ cycle }) => ({ cycle, status: "paid", due: cycle })),
      ),
    ).toMatchObject({ current: null, after: "0.00", paidOn: "2026-12" });
  });
});

describe("the next statements to pay", () => {
  const standing = (id: string, patch: object) =>
    ({
      card: {
        id,
        nickname: id,
        institutionId: null,
        payAccountId: null,
        archived: false,
      },
      pending: [],
      open: null,
      next: null,
      limit: null,
      nextDue: null,
      ...patch,
    }) as unknown as ReturnType<typeof cardOverview>[number] & { next: null };
  const owed = (due: string, status: string, outstanding = "10.00") => ({
    cycle: due.slice(0, 7),
    closing: due,
    due,
    status,
    outstanding,
  });
  const list = (...cards: ReturnType<typeof standing>[]) =>
    dueInvoices(cards, "2026-12-25").map(({ cardId, days, state }) => [
      cardId,
      days,
      state,
    ]);
  it("orders by due date, counts the days and skips what is archived or zero", () => {
    expect(
      list(
        standing("a", {
          pending: [
            owed("2026-12-20", "overdue"),
            owed("2026-12-28", "closed"),
          ],
          open: owed("2027-01-28", "open", "0.00"),
        }),
        standing("b", { open: owed("2026-12-26", "open") }),
        standing("c", {
          card: { id: "c", archived: true },
          open: owed("2026-12-25", "open"),
        }),
      ),
    ).toEqual([
      ["a", -5, "overdue"],
      ["b", 1, "open"],
      ["a", 3, "closed"],
    ]);
  });
  it("adds later cycles only up to four lines, and never drops what is certain", () => {
    const card = (id: string, day: string) =>
      standing(id, {
        open: owed(`2027-01-${day}`, "open"),
        next: owed(`2027-02-${day}`, "future"),
      });
    const three = list(card("a", "01"), card("b", "02"), card("c", "03"));
    expect(three.map(([, , state]) => state)).toEqual([
      "open",
      "open",
      "open",
      "installments",
    ]);
    const five = list(
      ...["01", "02", "03", "04", "05"].map((day) => card(day, day)),
    );
    expect(five).toHaveLength(5);
    expect(five.every(([, , state]) => state === "open")).toBe(true);
  });
});

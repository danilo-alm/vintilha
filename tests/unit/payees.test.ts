import { describe, expect, it } from "vitest";
import type { Charge } from "@/modules/cards/domain/card";
import type { Entry } from "@/modules/transactions/domain/ledger";
import {
  descriptionSuggestions,
  matchingPayees,
  payeeDetailPage,
  payeeRanking,
  payeesPage,
  payeeSuggestions,
} from "@/modules/transactions/read-models/payees";

let counter = 0;
const entry = (
  over: Partial<Entry> & { sentAs?: string; imported?: boolean } = {},
) => {
  const { sentAs, imported, ...fields } = over;
  return {
    id: `entry-${++counter}`,
    kind: "expense",
    amount: "10.00",
    currency: "BRL",
    accountId: "account",
    date: "2026-11-10",
    description: "Compra sintética",
    payee: "",
    categoryId: null,
    status: "posted",
    cardPayment: null,
    origin: {
      type: imported ? "import" : "manual",
      original: { payee: sentAs ?? fields.payee ?? "" },
    },
    ...fields,
  } as unknown as Entry;
};
const charge = (over: Partial<Charge> = {}) =>
  ({
    id: `charge-${++counter}`,
    version: 1,
    cardId: "card",
    kind: "purchase",
    date: "2026-11-10",
    description: "Pedido sintético",
    merchant: "",
    amount: "10.00",
    installments: 1,
    installmentNumber: null,
    firstCycle: "2026-11",
    categoryId: null,
    refundOf: null,
    requestId: null,
    ...over,
  }) as Charge;
const sources = (entries: Entry[], charges: Charge[] = []) => ({
  entries,
  charges,
  rates: [],
});

describe("payee suggestions", () => {
  it("joins accounts and cards, ignoring accents, case and spaces, under the latest spelling", () => {
    const list = payeeSuggestions(
      sources(
        [
          entry({ payee: "PADARIA DO ZE", date: "2026-10-01" }),
          entry({ payee: "Padaria do Zé", date: "2026-11-02" }),
        ],
        [charge({ merchant: "padaria  do zé", date: "2026-10-15" })],
      ),
    );
    expect(list.map(({ name }) => name)).toEqual(["Padaria do Zé"]);
  });
  it("puts what the person wrote or corrected before names only a bank sent", () => {
    const list = payeeSuggestions(
      sources(
        [
          entry({ payee: "BANCO *123", imported: true }),
          entry({ payee: "BANCO *123", imported: true }),
          entry({ payee: "Mercado", imported: true, sentAs: "MERC 01" }),
          entry({ payee: "Zeladora", date: "2026-01-01" }),
        ],
        [charge({ merchant: "LOJA*9", externalId: "synthetic" })],
      ),
    );
    expect(list.map(({ name }) => name)).toEqual([
      "Mercado",
      "Zeladora",
      "BANCO *123",
      "LOJA*9",
    ]);
  });
  it("brings the latest category of each kind", () => {
    const [ana] = payeeSuggestions(
      sources([
        entry({ payee: "Ana", categoryId: "old", date: "2026-01-01" }),
        entry({ payee: "Ana", categoryId: "new", date: "2026-02-01" }),
        entry({ payee: "Ana", date: "2026-03-01" }),
        entry({ payee: "Ana", kind: "income", categoryId: "pay" }),
      ]),
    );
    expect(ana!.categories).toEqual({ expense: "new", income: "pay" });
  });
  it("has nothing for own transfers, adjustments, invoice payments and blank names", () => {
    expect(
      payeeSuggestions(
        sources([
          entry({ payee: "Conta minha", kind: "transfer" }),
          entry({ payee: "Ajuste", kind: "adjustment" }),
          entry({
            payee: "Cartão",
            cardPayment: { cardId: "card", cycle: "2026-11" },
          }),
          entry({ payee: "  " }),
        ]),
      ),
    ).toEqual([]);
  });
  it("matches the start, then a word, then any part, and drops the name already complete", () => {
    const names = ["Supermar", "Casa Mar", "Márcia", "Outro"].map((name) => ({
      name,
    }));
    const match = (text: string, limit?: number) =>
      matchingPayees(names, text, limit).map(({ name }) => name);
    expect(match("mar")).toEqual(["Márcia", "Casa Mar", "Supermar"]);
    expect(match("mar", 1)).toEqual(["Márcia"]);
    expect(match("Márcia")).toEqual([]);
    // Another spelling of the same name is still worth offering.
    expect(match("marcia")).toEqual(["Márcia"]);
    expect(match("")).toHaveLength(4);
  });
});

describe("payee view", () => {
  it("adds accounts and cards exactly, with refunds taken from their purchase only once", () => {
    const bought = charge({ merchant: "iFood", amount: "0.30" });
    const [item] = payeesPage(
      sources(
        [entry({ payee: "ifood", amount: "0.10" })],
        [
          bought,
          charge({
            kind: "refund",
            merchant: "iFood",
            refundOf: bought.id,
            amount: "0.20",
          }),
        ],
      ),
    );
    expect(item).toMatchObject({ count: 2, spent: "0.20", received: "0.00" });
  });
  it("lists but never adds pending, isolated and unconverted records", () => {
    const page = payeeDetailPage(
      sources(
        [
          entry({ payee: "Loja", amount: "5.00" }),
          entry({ payee: "Loja", amount: "7.00", status: "pending" }),
          entry({ payee: "Loja", amount: "9.00", currency: "USD" }),
        ],
        [
          charge({
            merchant: "Loja",
            amount: "50.00",
            installments: 3,
            installmentNumber: 2,
          }),
        ],
      ),
      "loja",
    )!;
    expect(page.spent).toBe("5.00");
    expect(page.left).toEqual({ pending: 1, isolated: 1, unconverted: 1 });
    expect(page.records).toHaveLength(4);
    expect(page.records.find(({ currency }) => currency === "USD")!.value).toBe(
      null,
    );
  });
  it("keeps reimbursements apart from spending and income, with their sign", () => {
    const [ana] = payeesPage(
      sources([
        entry({
          payee: "Ana",
          kind: "reimbursement",
          direction: "out",
          amount: "30.00",
        }),
        entry({
          payee: "Ana",
          kind: "reimbursement",
          direction: "in",
          amount: "10.00",
        }),
      ]),
    );
    expect(ana).toMatchObject({
      spent: "0.00",
      received: "0.00",
      reimbursed: "-20.00",
    });
  });
  it("groups by month, newest first, and fills the months between in the chart", () => {
    const page = payeeDetailPage(
      sources([
        entry({ payee: "Ana", amount: "25.00", date: "2026-09-10" }),
        entry({ payee: "Ana", amount: "100.00", date: "2026-11-01" }),
        entry({
          payee: "Ana",
          amount: "50.00",
          date: "2026-11-30",
          kind: "income",
        }),
      ]),
      "ana",
    )!;
    expect(page.months.map(({ month, net }) => [month, net])).toEqual([
      ["2026-11", "-50.00"],
      ["2026-09", "-25.00"],
    ]);
    expect(page.columns).toEqual([
      { month: "2026-09", spent: "25.00", received: "0.00" },
      { month: "2026-10", spent: "0.00", received: "0.00" },
      { month: "2026-11", spent: "100.00", received: "50.00" },
    ]);
    expect(page).toMatchObject({
      main: "spent",
      since: "2026-09-10",
      times: 2,
      average: "62.50",
    });
  });
  it("joins a record whose description names the payee, as the movement detail does", () => {
    const state = sources([
      entry({ payee: "Mercado Sol" }),
      entry({ description: "MERCADO SOL" }),
      entry({ description: "Sem favorecido" }),
    ]);
    expect(payeesPage(state)).toHaveLength(1);
    expect(payeeDetailPage(state, "mercado sol")!.records).toHaveLength(2);
    expect(payeeDetailPage(state, "Sem favorecido")).toBeNull();
    expect(payeeDetailPage(state, "")).toBeNull();
  });
});
describe("card purchases without a merchant", () => {
  it("takes the text a bank sent as the name of the shop, month by month", () => {
    const bought = (date: string, amount: string) =>
      charge({
        description: "Doceria Sintética",
        externalId: `line-${date}`,
        date,
        amount,
      });
    const state = sources(
      [],
      [
        bought("2026-10-03", "12.30"),
        bought("2026-10-20", "7.70"),
        bought("2026-11-05", "15.00"),
      ],
    );
    expect(payeesPage(state)).toMatchObject([
      { name: "Doceria Sintética", count: 3, spent: "35.00" },
    ]);
    expect(payeeDetailPage(state, "DOCERIA SINTETICA")!.columns).toEqual([
      { month: "2026-10", spent: "20.00", received: "0.00" },
      { month: "2026-11", spent: "15.00", received: "0.00" },
    ]);
  });
  it("finds typed ones by description without listing them as payees", () => {
    const state = sources(
      [],
      [
        charge({ description: "Cinema" }),
        charge({ description: "cinema", date: "2026-10-01" }),
      ],
    );
    expect(payeesPage(state)).toEqual([]);
    expect(payeeDetailPage(state, "Cinema")).toMatchObject({
      name: "Cinema",
      times: 2,
      spent: "20.00",
    });
  });
});

it("ranks who was paid and who paid on separate scales, and keeps a pending one in sight", () => {
  const ranking = payeeRanking(
    payeesPage(
      sources([
        entry({ payee: "Ana", amount: "987654321.09", date: "2026-11-01" }),
        entry({ payee: "Bia", amount: "100.00", date: "2026-10-01" }),
        entry({ payee: "Bia", amount: "7.00", kind: "income" }),
        entry({ payee: "Cida", amount: "9.00", status: "pending" }),
      ]),
    ),
  );
  expect(ranking.out.items.map(({ name, amount }) => [name, amount])).toEqual([
    ["Ana", "987654321.09"],
    ["Bia", "100.00"],
    ["Cida", "0.00"],
  ]);
  expect(ranking.out.since).toBe("2026-10-01");
  expect(ranking.out.items[1]!.share).toBeGreaterThan(0);
  expect(ranking.in.items).toMatchObject([
    { name: "Bia", amount: "7.00", share: 100 },
  ]);
});

describe("description suggestions", () => {
  it("adds what the person wrote without a payee, never the text of a bank", () => {
    const known = descriptionSuggestions(
      sources(
        [
          entry({ payee: "Padaria do Zé", categoryId: "food" }),
          entry({ description: "Feira", categoryId: "food" }),
          entry({ description: "feira " }),
          entry({ description: "Aluguel", date: "2026-11-12" }),
          entry({ description: "PIX 8123", imported: true }),
          // Already the payee above.
          entry({ description: "padaria do ze" }),
        ],
        [charge({ description: "Cinema", categoryId: "fun" })],
      ),
    );
    expect(known.map(({ name, payee }) => [name, payee])).toEqual([
      ["Padaria do Zé", true],
      ["Feira", false],
      ["Aluguel", false],
      ["Cinema", false],
    ]);
    expect(known[1]!.categories.expense).toBe("food");
  });
});

import { describe, expect, it } from "vitest";
import { payInvoice } from "@/modules/cards/commands/pay-invoice";
import type { Card, CardsState, Charge } from "@/modules/cards/domain/card";
import { importCardStatement } from "@/modules/imports/commands/imports";
import { linesFromCsv } from "@/modules/imports/domain/parsers";
import { payOccurrence } from "@/modules/planning/commands/pay-occurrence";
import type { Recurrence } from "@/modules/planning/domain/recurrence";
import type { PlanningState } from "@/modules/planning/domain/state";
import { checkEntryAccounts } from "@/modules/transactions/commands/movement";
import {
  emptyLedgerState,
  type EntryDetails,
} from "@/modules/transactions/domain/ledger";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const code = (value: string) => expect.objectContaining({ code: value });
const real = { id: uuid(1), currency: "BRL" as const };
const dollar = { id: uuid(2), currency: "USD" as const };
const accounts = [real, dollar];
const tenantId = uuid(3);
function clock() {
  let next = 1000;
  return {
    today: "2026-11-12",
    now: "2026-11-12T12:00:00.000Z",
    newId: () => uuid(next++),
  };
}

describe("accounts of a movement", () => {
  const details = (over: Partial<EntryDetails>) =>
    ({
      kind: "transfer",
      amount: "10.00",
      currency: "BRL",
      accountId: real.id,
      destinationAccountId: null,
      ...over,
    }) as EntryDetails;
  it("accepts each end in the currency of its account", () => {
    checkEntryAccounts(accounts, details({}));
    checkEntryAccounts(
      accounts,
      details({ destinationAccountId: dollar.id, destinationCurrency: "USD" }),
    );
  });
  it("refuses another currency and an account the person does not have", () => {
    expect(() =>
      checkEntryAccounts(accounts, details({ accountId: dollar.id })),
    ).toThrow(code("invalid"));
    expect(() =>
      checkEntryAccounts(
        accounts,
        details({ destinationAccountId: dollar.id }),
      ),
    ).toThrow(code("invalid"));
    expect(() =>
      checkEntryAccounts(accounts, details({ accountId: uuid(9) })),
    ).toThrow(code("notFound"));
  });
});

const card: Card = {
  id: uuid(10),
  version: 1,
  nickname: "Cartão Sintético",
  institutionId: null,
  last4: null,
  product: "",
  closingDay: 10,
  dueDay: 17,
  creditLimit: null,
  payAccountId: null,
  currency: "BRL",
  archived: false,
};
const cardsWith = (charges: Partial<Charge>[] = []): CardsState => ({
  cards: [structuredClone(card)],
  charges: charges.map((over, index) => ({
    id: uuid(20 + index),
    version: 1,
    cardId: card.id,
    kind: "purchase",
    date: "2026-10-20",
    description: "Compra",
    merchant: "",
    amount: "100.00",
    installments: 3,
    installmentNumber: null,
    firstCycle: "2026-11",
    categoryId: null,
    refundOf: null,
    requestId: null,
    ...over,
  })),
  obligations: [],
});

describe("paying an invoice", () => {
  const pay = (
    ledger = emptyLedgerState(),
    over: object = {},
    context = clock(),
  ) =>
    payInvoice(
      ledger,
      {
        cards: cardsWith([{}]),
        accounts,
        cardId: card.id,
        tenantId,
        body: {
          requestId: uuid(50),
          cycle: "2026-11",
          accountId: real.id,
          date: "2026-11-15",
          amount: "33.34",
          ...over,
        },
      },
      context,
    );
  it("writes a cash outflow named after the invoice and tied to it", () => {
    const ledger = emptyLedgerState();
    pay(ledger);
    expect(ledger.entries).toHaveLength(1);
    expect(ledger.entries[0]).toMatchObject({
      kind: "expense",
      amount: "33.34",
      description: "Fatura Cartão Sintético 2026-11",
      cardPayment: { cardId: card.id, cycle: "2026-11" },
      categoryId: null,
      status: "posted",
    });
  });
  it("accepts the last cent and nothing past it", () => {
    const ledger = emptyLedgerState();
    pay(ledger, { amount: "33.33" });
    expect(() => pay(ledger, { requestId: uuid(51), amount: "0.02" })).toThrow(
      code("invalid"),
    );
    pay(ledger, { requestId: uuid(52), amount: "0.01" });
    expect(ledger.entries).toHaveLength(2);
  });
  it("answers a repeated request with the same payment", () => {
    const ledger = emptyLedgerState();
    const context = clock();
    const first = pay(ledger, {}, context);
    expect(pay(ledger, {}, context).id).toBe(first.id);
    expect(ledger.entries).toHaveLength(1);
  });
  it.each([
    ["an invoice that has not started", { cycle: "2027-01" }, "invalid"],
    ["an invoice that does not exist", { cycle: "2025-01" }, "notFound"],
    ["an account in another currency", { accountId: dollar.id }, "invalid"],
    ["an unknown account", { accountId: uuid(9) }, "notFound"],
  ])("refuses %s and writes nothing", (_, over, expected) => {
    const ledger = emptyLedgerState();
    expect(() => pay(ledger, over)).toThrow(code(expected));
    expect(ledger.entries).toEqual([]);
  });
});

describe("paying an expected occurrence", () => {
  const planning = (over: Partial<Recurrence> = {}): PlanningState => ({
    budgets: [],
    goals: [],
    scenarios: [],
    dismissals: [],
    envelopes: [],
    recurrences: [
      {
        id: uuid(60),
        version: 1,
        name: "Aluguel",
        kind: "expense",
        amount: "1500.00",
        amountType: "fixed",
        unit: "month",
        interval: 1,
        startDate: "2026-01-05",
        endDate: null,
        accountId: real.id,
        categoryId: null,
        active: true,
        links: [],
        exceptions: [],
        ...over,
      } as Recurrence,
    ],
  });
  const context = clock();
  const pay = (
    state: PlanningState,
    ledger = emptyLedgerState(),
    over: object = {},
  ) =>
    payOccurrence(
      state,
      ledger,
      {
        id: uuid(60),
        accounts,
        tenantId,
        body: { requestId: uuid(70), date: "2026-11-05", ...over },
      },
      context,
    );
  it("writes the expected value and links it to the date of the series", () => {
    const state = planning();
    const ledger = emptyLedgerState();
    const entry = pay(state, ledger, { paidOn: "2026-11-07" });
    expect(entry).toMatchObject({
      amount: "1500.00",
      date: "2026-11-07",
      description: "Aluguel",
    });
    expect(state.recurrences[0]!.links).toEqual([
      { date: "2026-11-05", entryId: entry.id },
    ]);
  });
  it("prefers the value given, then the one changed for that date", () => {
    const changed = () =>
      planning({
        exceptions: [
          { date: "2026-11-05", action: "override", amount: "1600.5" },
        ] as Recurrence["exceptions"],
      });
    expect(pay(changed()).amount).toBe("1600.50");
    expect(pay(changed(), undefined, { amount: "12.3" }).amount).toBe("12.30");
  });
  it("uses the currency of the account that paid", () => {
    expect(pay(planning(), undefined, { accountId: dollar.id }).currency).toBe(
      "USD",
    );
  });
  it("answers a repeated request, and refuses paying the same date twice", () => {
    const state = planning();
    const ledger = emptyLedgerState();
    const first = pay(state, ledger);
    expect(pay(state, ledger).id).toBe(first.id);
    expect(() => pay(state, ledger, { requestId: uuid(71) })).toThrow(
      code("conflict"),
    );
    // One movement never realizes two dates.
    expect(() => pay(state, ledger, { date: "2026-12-05" })).toThrow(
      code("conflict"),
    );
    expect(ledger.entries).toHaveLength(1);
    expect(state.recurrences[0]!.links).toHaveLength(1);
  });
  it("lets the date be paid again after its movement was removed", () => {
    const state = planning();
    const ledger = emptyLedgerState();
    pay(state, ledger);
    ledger.entries = [];
    const again = pay(state, ledger, { requestId: uuid(72) });
    expect(state.recurrences[0]!.links).toEqual([
      { date: "2026-11-05", entryId: again.id },
    ]);
  });
  it.each([
    ["a date outside the series", { date: "2026-11-06" }, "invalid"],
    ["a zero value", { amount: "0" }, "invalid"],
    ["a day that does not exist", { paidOn: "2026-02-31" }, "invalid"],
    ["an unknown account", { accountId: uuid(9) }, "notFound"],
  ])("refuses %s and writes nothing", (_, over, expected) => {
    const state = planning();
    const ledger = emptyLedgerState();
    expect(() => pay(state, ledger, over)).toThrow(code(expected));
    expect(ledger.entries).toEqual([]);
    expect(state.recurrences[0]!.links).toEqual([]);
  });
});

describe("importing a card statement", () => {
  const content = [
    "data;descricao;valor",
    "20/10/2026;Loja 2/5;-100,00",
    "21/10/2026;Estorno;15,50",
    "22/10/2026;Ignorada;-7,00",
    "data ruim;Inválida;10,00",
  ].join("\n");
  const options = {
    hasHeader: true,
    delimiter: ";" as const,
    dateFormat: "dd/mm/yyyy" as const,
    decimalSeparator: "," as const,
    mapping: { date: 0, description: 1, amount: 2 },
  };
  const target = {
    type: "card" as const,
    id: card.id,
    cycle: "2026-11",
  };
  const lines = linesFromCsv(content, options as never);
  const skipped = lines.find((line) => line.description === "Ignorada")!.line;
  const run = (
    cards: CardsState,
    ledger = emptyLedgerState(),
    requestId = uuid(80),
  ) =>
    importCardStatement(
      cards,
      ledger,
      {
        requestId,
        cardId: card.id,
        cycle: "2026-11",
        source: {
          format: "csv",
          fileName: "fatura.csv",
          content,
          target,
          options,
        } as never,
        lines,
        decide: new Map([[skipped, "skip" as const]]),
      },
      clock(),
    );
  it("turns lines into charges of the invoice and records the file", () => {
    const cards = cardsWith();
    const ledger = emptyLedgerState();
    const batch = run(cards, ledger);
    expect(batch.counts).toEqual({
      imported: 2,
      duplicate: 0,
      skipped: 1,
      rejected: 1,
    });
    expect(cards.charges).toMatchObject([
      {
        kind: "purchase",
        amount: "100.00",
        installments: 5,
        installmentNumber: 2,
        firstCycle: "2026-11",
      },
      { kind: "refund", amount: "15.50", installments: 1 },
    ]);
    expect(ledger.entries).toEqual([]);
    const recorded = ledger.imports[0]!.rows.flatMap((row) =>
      row.recordId ? [row.recordId] : [],
    );
    expect(recorded).toEqual(cards.charges.map((charge) => charge.id));
  });
  it("creates nothing again for the same request or the same file", () => {
    const cards = cardsWith();
    const ledger = emptyLedgerState();
    const first = run(cards, ledger);
    expect(run(cards, ledger)).toEqual(first);
    expect(run(cards, ledger, uuid(81)).counts).toMatchObject({
      imported: 0,
      duplicate: 2,
    });
    expect(cards.charges).toHaveLength(2);
    expect(ledger.imports).toHaveLength(2);
  });
  it("refuses a card the person does not have, without recording the file", () => {
    const ledger = emptyLedgerState();
    expect(() => run({ ...cardsWith(), cards: [] }, ledger)).toThrow(
      code("notFound"),
    );
    expect(ledger.imports).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import {
  schedule,
  type Charge,
  type ScheduledItem,
} from "@/modules/cards/domain/card";
import {
  envelopeMonth,
  unassignedMoney,
  type BudgetEntry,
  type Envelope,
  type EnvelopeFacts,
} from "@/modules/planning/domain/budget";

const today = "2026-12-26";
const envelope = (over: Partial<Envelope> = {}): Envelope => ({
  id: "e",
  version: 1,
  archived: false,
  name: "Mercado",
  categoryIds: ["food"],
  allocations: { "2026-12": "300.00" },
  ...over,
});
const entry = (over: Partial<BudgetEntry> = {}): BudgetEntry => ({
  date: "2026-12-10",
  amount: "50.00",
  kind: "expense",
  status: "posted",
  categoryId: "food",
  ...over,
});
const charge = (over: Partial<Charge> = {}): Charge => ({
  id: "p",
  version: 1,
  cardId: "card",
  kind: "purchase",
  date: "2026-12-10",
  description: "Compra sintética",
  merchant: "",
  amount: "50.00",
  installments: 1,
  installmentNumber: null,
  firstCycle: "2026-12",
  categoryId: "food",
  refundOf: null,
  requestId: null,
  ...over,
});
const facts = (over: Partial<EnvelopeFacts> = {}): EnvelopeFacts => ({
  entries: [],
  charges: [],
  parents: new Map([["food", null]]),
  today,
  ...over,
});
const invoice = (items: ScheduledItem[], outstanding: string) => ({
  items,
  outstanding,
});
const left = (
  balance: string,
  known: EnvelopeFacts,
  invoices: ReturnType<typeof invoice>[] = [],
  envelopes = [envelope()],
) =>
  unassignedMoney({
    accounts: [{ id: "a", balance }],
    reservations: [],
    invoices,
    envelopes,
    facts: known,
  })!.amount;

describe("what an envelope spent", () => {
  it("counts a card purchase on its day, even when the invoice is of the next cycle", () => {
    const result = envelopeMonth(
      envelope(),
      "2026-12",
      facts({ charges: [charge({ firstCycle: "2027-01" })] }),
    );
    expect(result).toMatchObject({ spent: "50.00", available: "250.00" });
  });
  it("counts one installment per month, and none before its month", () => {
    const charges = [
      charge({ amount: "100.00", installments: 3, firstCycle: "2027-01" }),
    ];
    expect(envelopeMonth(envelope(), "2026-12", facts({ charges })).spent).toBe(
      "33.34",
    );
    expect(
      envelopeMonth(
        envelope(),
        "2027-01",
        facts({ charges, today: "2027-01-05" }),
      ),
    ).toMatchObject({ carry: "266.66", spent: "33.33" });
  });
  it("counts an isolated installment in its invoice and returns a refund to the category of the purchase", () => {
    const charges = [
      charge({
        id: "i",
        installments: 5,
        installmentNumber: 4,
        date: "2026-09-10",
      }),
      charge({
        id: "r",
        kind: "refund",
        refundOf: "i",
        amount: "20.00",
        categoryId: null,
      }),
    ];
    expect(envelopeMonth(envelope(), "2026-12", facts({ charges })).spent).toBe(
      "30.00",
    );
  });
  it("never counts the payment of the invoice or a day that has not come", () => {
    const entries = [
      entry({ cardPayment: { cardId: "card" } }),
      entry({ date: "2026-12-30" }),
      entry({ status: "pending" }),
    ];
    const charges = [charge({ date: "2026-12-29" })];
    expect(
      envelopeMonth(envelope(), "2026-12", facts({ entries, charges })).spent,
    ).toBe("0.00");
  });
  it("leaves out what was spent before the envelope received money", () => {
    const entries = [
      entry({ date: "2026-10-10", amount: "900.00" }),
      entry({ date: "2026-12-10" }),
    ];
    expect(
      envelopeMonth(envelope(), "2026-12", facts({ entries })),
    ).toMatchObject({ carry: "0.00", available: "250.00" });
    expect(
      envelopeMonth(
        envelope({ allocations: {} }),
        "2026-12",
        facts({ entries }),
      ),
    ).toMatchObject({ carry: "0.00", available: "-50.00" });
  });
});

describe("money without a destination", () => {
  it("starts from the balances and closes with every part", () => {
    expect(
      unassignedMoney({
        accounts: [
          { id: "a", balance: "1000.00" },
          { id: "b", balance: null },
        ],
        reservations: [
          { accountId: "a", amount: "100.00" },
          { accountId: null, amount: "10.00" },
          { accountId: "b", amount: "999.00" },
        ],
        invoices: [invoice(schedule(charge()), "50.00")],
        envelopes: [envelope()],
        facts: facts({ charges: [charge()] }),
      }),
    ).toEqual({
      balance: "1000.00",
      reserved: "110.00",
      invoices: "50.00",
      envelopes: "250.00",
      amount: "590.00",
    });
  });
  it("does not change when a purchase leaves the envelope, in the account or on the card, nor when the invoice is paid", () => {
    const charges = [charge({ firstCycle: "2027-01" })];
    const items = charges.flatMap(schedule);
    expect(left("1000.00", facts())).toBe("700.00");
    expect(left("950.00", facts({ entries: [entry()] }))).toBe("700.00");
    expect(left("1000.00", facts({ charges }), [invoice(items, "50.00")])).toBe(
      "700.00",
    );
    expect(
      left(
        "950.00",
        facts({
          charges,
          entries: [entry({ cardPayment: { cardId: "card" } })],
        }),
        [invoice(items, "0.00")],
      ),
    ).toBe("700.00");
  });
  it("takes from an invoice only the installments that already count", () => {
    const charges = [charge({ amount: "90.00", installments: 3 })];
    const items = charges.flatMap(schedule);
    expect(
      left(
        "1000.00",
        facts({ charges }),
        items.map((item) => invoice([item], item.amount)),
      ),
    ).toBe("700.00");
  });
  it("covers with free money what an envelope spent beyond what it had", () => {
    expect(
      left("600.00", facts({ entries: [entry({ amount: "400.00" })] })),
    ).toBe("600.00");
  });
  it("holds what was assigned to a later month and can be negative", () => {
    const later = envelope({
      allocations: { "2026-12": "300.00", "2027-01": "200.00" },
    });
    expect(left("400.00", facts(), [], [later])).toBe("-100.00");
  });
  it("is unknown without a known balance", () => {
    expect(
      unassignedMoney({
        accounts: [{ id: "a", balance: null }],
        reservations: [],
        invoices: [],
        envelopes: [],
        facts: facts(),
      }),
    ).toBeNull();
  });
});

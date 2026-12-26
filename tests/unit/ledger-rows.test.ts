import { describe, expect, it } from "vitest";
import { evidenceMonths } from "@/modules/transactions/read-models/evidence-months";
import {
  ledgerPending,
  ledgerRows,
} from "@/modules/transactions/read-models/ledger-rows";
import type { Evidence } from "@/modules/transactions/domain/ledger";
import { purchasesBetween } from "@/modules/cards/read-models/cards";

const entry = (given: Record<string, unknown> = {}) =>
  ({
    id: "a",
    kind: "expense",
    amount: "10.00",
    currency: "BRL",
    accountId: "one",
    destinationAccountId: null,
    date: "2026-12-10",
    destinationDate: null,
    destinationAmount: null,
    destinationCurrency: null,
    direction: null,
    status: "posted",
    categoryId: null,
    cardPayment: undefined,
    splits: null,
    ...given,
  }) as unknown as Parameters<typeof ledgerRows>[0][number] &
    Parameters<typeof ledgerPending>[0][number];
const leg = (given: Partial<Evidence>): Evidence => ({
  entryId: "a",
  accountId: "one",
  date: "2026-12-10",
  amount: "-10.00",
  kind: "expense",
  ...given,
});

describe("rows of the movements", () => {
  it("writes each day once, the newest first", () => {
    const rows = ledgerRows(
      [
        entry({ id: "a" }),
        entry({ id: "b", date: "2026-12-12" }),
        entry({ id: "c" }),
      ],
      [],
    );
    expect(rows.map(({ entry: { id }, opensDay }) => [id, opensDay])).toEqual([
      ["b", true],
      ["a", true],
      ["c", false],
    ]);
  });
  it("shows a foreign value in reais beside the original, and says when no rate is known", () => {
    const dollar = {
      amount: "-55.00",
      currency: "USD" as const,
      originalAmount: "-10.00",
    };
    const [known] = ledgerRows(
      [entry({ currency: "USD" })],
      [leg({ ...dollar, rate: "5.50" })],
    );
    expect(known).toMatchObject({
      value: "-55.00",
      currency: "BRL",
      original: { value: "10.00", currency: "USD" },
      withoutRate: false,
    });
    const [unknown] = ledgerRows(
      [entry({ currency: "USD" })],
      [leg({ ...dollar, amount: "-10.00", rate: null })],
    );
    expect(unknown).toMatchObject({
      value: "-10.00",
      currency: "USD",
      original: null,
      withoutRate: true,
    });
  });
  it("gives a transfer the sign of the side in view, and none when both are", () => {
    const transfer = entry({ kind: "transfer", destinationAccountId: "two" });
    const out = leg({ kind: "transfer" });
    const arrived = leg({
      kind: "transfer",
      accountId: "two",
      amount: "10.00",
      date: "2026-12-11",
    });
    expect(ledgerRows([transfer], [out, arrived])[0]).toMatchObject({
      neutral: true,
      value: "10.00",
    });
    expect(ledgerRows([transfer], [arrived])[0]).toMatchObject({
      neutral: false,
      value: "10.00",
      date: "2026-12-11",
    });
  });
  it("counts what still asks for something", () => {
    expect(
      ledgerPending([
        entry({ status: "pending" }),
        entry({ categoryId: "food" }),
        entry({ kind: "transfer" }),
      ]),
    ).toEqual({ pending: 1, uncategorized: 1 });
  });
});

describe("what makes up a total", () => {
  it("adds each month to the cent and says what goes out without a sign", () => {
    const months = evidenceMonths(
      [
        leg({ amount: "-0.10" }),
        leg({ amount: "-0.20", accountId: "two" }),
        leg({ amount: "-0.60", date: "2026-11-30" }),
      ],
      "expense",
    );
    expect(months).toMatchObject({
      total: "0.90",
      accounts: 2,
      months: [
        { month: "2026-12", amount: "0.30", share: 50 },
        { month: "2026-11", amount: "0.60", share: 100 },
      ],
    });
  });
  it("keeps the sign of a result and answers an empty total", () => {
    expect(evidenceMonths([leg({})], "result").total).toBe("-10.00");
    expect(evidenceMonths([], "income")).toEqual({
      total: "0.00",
      accounts: 0,
      months: [],
    });
  });
});

it("adds the purchases made in a period, as the start page does", () => {
  const charge = (given: Record<string, unknown>) =>
    ({
      id: "p",
      cardId: "card",
      kind: "purchase",
      amount: "100.00",
      date: "2026-12-31",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-12",
      refundOf: null,
      categoryId: null,
      ...given,
    }) as unknown as Parameters<typeof purchasesBetween>[0][number];
  const { total } = purchasesBetween(
    [
      charge({}),
      charge({ id: "r", kind: "refund", refundOf: "p", amount: "30.00" }),
      charge({ id: "i", installmentNumber: 2, installments: 3 }),
      charge({ id: "n", date: "2027-01-01" }),
    ],
    "2026-12-01",
    "2026-12-31",
  );
  expect(total).toBe("100.00");
});

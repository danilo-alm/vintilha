import { describe, expect, it } from "vitest";
import { freeToSpend } from "@/modules/planning/domain/projection";
import type { Occurrence } from "@/modules/planning/domain/recurrence";
import { starterLabels } from "@/modules/transactions/domain/starter-labels";
import { addStarterLabels } from "@/modules/transactions/commands/ledger";
import type { LedgerState } from "@/modules/transactions/domain/ledger";

const occurrence = (
  kind: "income" | "expense",
  effectiveDate: string,
  amount: string,
  extra: Partial<Occurrence> = {},
) =>
  ({
    recurrenceId: "r",
    name: kind === "income" ? "Salário" : "Aluguel",
    kind,
    status: "expected",
    date: effectiveDate,
    effectiveDate,
    amount,
    accountId: "a",
    ...extra,
  }) as Occurrence;
const invoice = (due: string, outstanding: string) => ({
  cardId: "c",
  cycle: due.slice(0, 7),
  due,
  outstanding,
  accountId: null,
});
const base = {
  today: "2026-12-22",
  withoutIncome: "2027-01-21",
  accounts: [{ id: "a", name: "Conta", balance: "1000.00" }],
  occurrences: [] as Occurrence[],
  invoices: [] as ReturnType<typeof invoice>[],
  pending: [] as { accountId: string; date: string; amount: string }[],
  reservations: [] as { accountId: string | null; amount: string }[],
};

describe("free to spend until the next income", () => {
  it("subtracts reserves, bills and invoices, and never adds the coming income", () => {
    const free = freeToSpend({
      ...base,
      occurrences: [
        occurrence("income", "2027-01-04", "5000.00"),
        occurrence("expense", "2026-12-28", "300.00"),
        // Paid on the income's own day: the income covers it.
        occurrence("expense", "2027-01-04", "900.00"),
      ],
      invoices: [
        invoice("2026-12-30", "150.10"),
        invoice("2027-01-08", "999.00"),
      ],
      pending: [
        { accountId: "a", date: "2026-12-24", amount: "-49.90" },
        { accountId: "a", date: "2026-12-24", amount: "80.00" },
      ],
      reservations: [{ accountId: "a", amount: "100.00" }],
    });
    expect(free).toEqual({
      until: "2027-01-03",
      nextIncome: { name: "Salário", date: "2027-01-04", amount: "5000.00" },
      balance: "1000.00",
      reserved: "100.00",
      bills: "349.90",
      invoices: "150.10",
      amount: "400.00",
      perDay: "30.76",
      days: 13,
      negative: false,
      accountIds: ["a"],
      // One by one, in the order of the dates: they add up to the bills and the invoices.
      dues: expect.arrayContaining([
        expect.objectContaining({ date: "2026-12-24", amount: "49.90" }),
        expect.objectContaining({ date: "2026-12-28", amount: "300.00" }),
        expect.objectContaining({ date: "2026-12-30", amount: "150.10" }),
      ]),
    });
    expect(free!.dues.map(({ date }) => date)).toEqual([
      "2026-12-24",
      "2026-12-28",
      "2026-12-30",
    ]);
  });
  it("counts an overdue invoice and says when the money does not cover it", () => {
    const free = freeToSpend({
      ...base,
      invoices: [invoice("2026-12-10", "1200.00")],
    });
    expect(free).toMatchObject({
      invoices: "1200.00",
      amount: "-200.00",
      negative: true,
      perDay: null,
      nextIncome: null,
      until: "2027-01-21",
    });
  });
  it("leaves out unknown balances and reserves kept in other accounts", () => {
    const free = freeToSpend({
      ...base,
      accounts: [
        ...base.accounts,
        { id: "b", name: "Sem saldo", balance: null },
      ],
      reservations: [{ accountId: "savings", amount: "700.00" }],
      pending: [{ accountId: "b", date: "2026-12-24", amount: "-10.00" }],
    });
    expect(free).toMatchObject({ balance: "1000.00", amount: "1000.00" });
  });
  it("is absent, not zero, without any known balance (D-37)", () => {
    expect(
      freeToSpend({
        ...base,
        accounts: [{ id: "a", name: "Conta", balance: null }],
      }),
    ).toBeNull();
  });
});

describe("ready-made categories", () => {
  it("creates the set once, keeping a category the person already has", () => {
    let id = 0;
    const context = { newId: () => String(++id), now: "2026-12-22T00:00:00Z" };
    const state = {
      labels: [
        {
          id: "mine",
          name: "mercado",
          type: "category",
          icon: "food",
          parentId: null,
          version: 1,
        },
      ],
    } as unknown as LedgerState;
    const total = starterLabels("pt-BR").length;
    expect(addStarterLabels(state, "pt-BR", context as never)).toHaveLength(
      total - 1,
    );
    expect(addStarterLabels(state, "pt-BR", context as never)).toEqual([]);
    expect(state.labels).toHaveLength(total);
    expect(state.labels.find(({ id }) => id === "mine")?.name).toBe("mercado");
  });
  it("offers the same set in both languages", () => {
    expect(starterLabels("en").map(({ icon }) => icon)).toEqual(
      starterLabels("pt-BR").map(({ icon }) => icon),
    );
  });
});

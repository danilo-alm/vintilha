import { describe, expect, it } from "vitest";
import { accountDetailPage } from "@/modules/accounts/read-models/account-detail";

describe("account detail screen", () => {
  it("keeps the account filter and projects only the open months", () => {
    // 21 in November and the oldest one in October.
    const entries = Array.from({ length: 22 }, (_, index) => ({
      id: `synthetic-entry-${index}`,
      kind: "expense",
      amount: "12.50",
      currency: "BRL",
      accountId: "synthetic-account",
      destinationAccountId: null,
      date: index < 21 ? "2026-11-10" : "2026-10-10",
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      description: `Movimento sintético ${index}`,
      payee: "Loja sintética",
      categoryId: null,
      tagIds: [],
      status: "pending",
      direction: "out",
      splits: [
        {
          id: "private-split",
          categoryId: "synthetic-category",
          amount: "12.50",
          note: "private note",
        },
      ],
      cardPayment: null,
      reconciliationId: null,
      version: 5,
      history: [{ version: 4, details: { amount: "private-history-value" } }],
      origin: { original: { description: "private source details" } },
    }));
    const accounts = [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: null,
        type: "checking",
        currency: "BRL",
        favorite: false,
        maskedIdentifier: null,
        archived: false,
        version: 2,
        sortOrder: 1,
      },
    ];
    const summary = {
      accountId: "synthetic-account",
      status: "calculated",
      reference: {
        date: "2026-11-01",
        amount: "100.00",
        note: "synthetic",
        version: 2,
        recordedAt: "2026-11-01",
      },
      balance: "87.50",
      currency: "BRL",
      presentation: "87.50",
      movementsCounted: 1,
      movementsBeforeReference: 0,
      pendingCount: 1,
      pendingAmount: "12.50",
      latestMovement: "2026-11-10",
    };
    const result = {
      entries,
      evidence: [
        {
          entryId: "synthetic-entry-0",
          accountId: "synthetic-account",
          date: "2026-11-10",
          amount: "12.50",
          kind: "expense",
          currency: "BRL",
        },
      ],
      pending: [
        {
          entryId: "synthetic-entry-0",
          accountId: "synthetic-account",
          date: "2026-11-10",
          amount: "12.50",
          kind: "expense",
          currency: "BRL",
        },
      ],
      unconverted: [],
      filters: { accountId: "synthetic-account", status: "pending" },
    };
    const labels = [
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
        icon: "home",
        parentId: null,
        version: 7,
      },
    ];
    const page = (months?: number) =>
      JSON.parse(
        JSON.stringify(
          accountDetailPage(
            {
              account: accounts[0]!,
              summary,
              result,
              allAccounts: accounts,
              labels,
              reconciliations: [
                { id: "synthetic-reconciliation", status: "open" },
              ],
            } as never,
            {
              id: "synthetic-account",
              today: "2026-11-11",
              view: "pending",
              filter: { status: "pending" },
              months,
            },
          ),
        ),
      );
    const body = page();
    expect(body.view).toBe("pending");
    expect(body.summary).toEqual({
      balance: "87.50",
      presentation: "87.50",
      reference: {
        date: "2026-11-01",
        amount: "100.00",
        note: "synthetic",
        version: 2,
      },
      movementsCounted: 1,
      pendingCount: 1,
      pendingAmount: "12.50",
      latestMovement: "2026-11-10",
      movementsBeforeReference: 0,
      currency: "BRL",
      statement: null,
      positions: null,
    });
    expect(body.summary).not.toHaveProperty("accountId");
    expect(body.summary).not.toHaveProperty("status");
    expect(body.entryCount).toBe(22);
    expect(body.result.entries).toHaveLength(21);
    expect(body.months).toMatchObject([{ month: "2026-11" }]);
    expect(body.nextMonth).toBe("2026-10");
    const whole = page(2);
    expect(whole.result.entries).toHaveLength(22);
    expect(whole.months[1]).toEqual({
      month: "2026-10",
      entryIds: ["synthetic-entry-21"],
    });
    expect(whole.nextMonth).toBeNull();
    expect(body.result.entries[0]).toEqual({
      id: "synthetic-entry-0",
      kind: "expense",
      amount: "12.50",
      currency: "BRL",
      accountId: "synthetic-account",
      destinationAccountId: null,
      date: "2026-11-10",
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      description: "Movimento sintético 0",
      payee: "Loja sintética",
      categoryId: null,
      tagIds: [],
      status: "pending",
      direction: "out",
      splits: [{ categoryId: "synthetic-category" }],
      cardPayment: false,
      reconciliationId: false,
      origin: { method: null },
    });
    expect(JSON.stringify(body)).not.toContain("private-history-value");
    expect(JSON.stringify(body)).not.toContain("private-split");
    expect(JSON.stringify(body)).not.toContain("private source details");
    expect(body.accounts).toEqual([
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: null,
        currency: "BRL",
        archived: false,
        type: "checking",
      },
    ]);
    expect(body.labels).toEqual([
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
        icon: "home",
        parentId: null,
      },
    ]);
    expect(body.openReconciliationId).toBe("synthetic-reconciliation");
  });
});

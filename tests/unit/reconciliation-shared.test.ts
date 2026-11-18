import { describe, expect, it } from "vitest";
import { differenceResult } from "@/modules/balances/domain/balance";
import {
  adjustReconciliation,
  closeReconciliation,
  removeReconciliation,
  reopenReconciliation,
  startReconciliation,
} from "@/modules/reconciliation/commands/reconciliations";
import {
  adjustmentPreview,
  latestStatements,
  reconciliationDetailPage,
  reconciliationSituation,
} from "@/modules/reconciliation/read-models/reconciliations";
import { insertEntry } from "@/modules/transactions/commands/ledger";
import {
  emptyLedgerState,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";

const tenantId = "11111111-1111-4111-8111-111111111111";
const account = "22222222-2222-4222-8222-222222222222";
let counter = 0;
const context = {
  now: "2026-11-12T10:00:00.000Z",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const spend = (state: LedgerState, amount: string, date: string) =>
  insertEntry(
    state,
    {
      tenantId,
      requestId: context.newId(),
      payment: null,
      details: {
        kind: "expense",
        amount,
        currency: "BRL",
        accountId: account,
        destinationAccountId: null,
        date,
        destinationDate: null,
        description: "Gasto sintético",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    },
    context,
  );
const reference = { date: "2026-11-01", amount: "100.00" };
const start = (state: LedgerState, statementBalance: string) =>
  startReconciliation(
    state,
    {
      requestId: context.newId(),
      accountId: account,
      from: "2026-11-01",
      to: "2026-11-30",
      statementBalance,
      note: "",
    },
    context,
  );

describe("reconciliation read models", () => {
  it("compares the bank figure with the balance on the last day, to the cent", () => {
    const state = structuredClone(emptyLedgerState());
    spend(state, "0.01", "2026-11-03");
    const item = start(state, "99.98");
    expect(
      reconciliationSituation(state.entries, item, reference),
    ).toMatchObject({
      calculated: "99.99",
      difference: "-0.01",
      canClose: false,
      limitation: null,
    });
    expect(reconciliationSituation(state.entries, item, null)).toMatchObject({
      calculated: null,
      difference: null,
      limitation: "noReference",
    });
    expect(differenceResult("-0.01")).toBe("below");
    expect(differenceResult("0.00")).toBe("matches");
    expect(differenceResult(null)).toBeNull();
  });

  it("previews an adjustment by direction and absolute amount", () => {
    expect(
      adjustmentPreview({
        statementBalance: "99.98",
        to: "2026-11-30",
        difference: "-0.01",
        calculated: "99.99",
        pendingCount: 0,
      }),
    ).toEqual({
      difference: "-0.01",
      direction: "out",
      amount: "0.01",
      balanceBefore: "99.99",
      balanceAfter: "99.98",
      date: "2026-11-30",
      pendingCount: 0,
    });
    expect(
      adjustmentPreview({
        statementBalance: "1",
        to: "2026-11-30",
        difference: null,
        calculated: null,
        pendingCount: 0,
      }),
    ).toBeNull();
  });

  it("keeps the latest statement of each account", () => {
    const state = structuredClone(emptyLedgerState());
    start(state, "10.00");
    state.reconciliations.push({
      ...state.reconciliations[0]!,
      id: "x",
      to: "2026-12-31",
      statementBalance: "20.00",
    });
    expect(latestStatements(state.reconciliations)).toEqual([
      { accountId: account, amount: "20.00", date: "2026-12-31" },
    ]);
  });
});

describe("reconciliation commands", () => {
  it("adjusts the difference explicitly, then closes and protects the period", () => {
    const state = structuredClone(emptyLedgerState());
    spend(state, "0.01", "2026-11-03");
    const item = start(state, "99.98");
    const preview = adjustmentPreview({
      ...item,
      ...reconciliationSituation(state.entries, item, reference),
    })!;
    const { entry } = adjustReconciliation(
      state,
      {
        id: item.id,
        version: 0,
        justification: "Tarifa sintética",
        preview,
        currency: "BRL",
        tenantId,
      },
      context,
    );
    expect(entry).toMatchObject({
      kind: "adjustment",
      amount: "0.01",
      direction: "out",
    });
    const situation = reconciliationSituation(state.entries, item, reference);
    expect(situation).toMatchObject({ difference: "0.00", canClose: true });
    expect(() =>
      closeReconciliation(
        state,
        { id: item.id, version: 0, seenIds: [] },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
    closeReconciliation(
      state,
      {
        id: item.id,
        version: 0,
        seenIds: situation.movements.map((m) => m.id),
      },
      context,
    );
    expect(state.entries.every((e) => e.reconciliationId === item.id)).toBe(
      true,
    );
    expect(() => removeReconciliation(state, { id: item.id })).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
    reopenReconciliation(state, { id: item.id, version: 0 });
    expect(state.entries.every((e) => e.reconciliationId === null)).toBe(true);
  });

  it("never confers a closed period twice", () => {
    const state = structuredClone(emptyLedgerState());
    const item = start(state, "100.00");
    item.status = "closed";
    expect(() => start(state, "100.00")).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
  });
});

describe("reconciliation screen", () => {
  it("shows the first 50 movements of the period with the full count, without private fields", () => {
    const state = structuredClone(emptyLedgerState());
    for (let day = 0; day < 57; day += 1)
      spend(
        state,
        "1.00",
        `2026-11-${String((day % 28) + 1).padStart(2, "0")}`,
      );
    state.entries[0]!.origin.original.description = "Original sintético";
    const item = start(state, "43.00");
    const page = reconciliationDetailPage(
      {
        ledger: state,
        accounts: [
          {
            id: account,
            nickname: "Conta sintética",
            currency: "BRL",
            institutionId: "bb",
            archived: false,
            type: "checking",
          } as never,
        ],
        references: [{ accountId: account, ...reference }],
        today: "2026-11-30",
      },
      item.id,
    );
    expect(page.result.entries).toHaveLength(50);
    expect(page.result.entryCount).toBe(57);
    expect(page.item).toMatchObject({
      calculated: "43.00",
      difference: "0.00",
      entryCount: 0,
    });
    expect(page.today).toBe("2026-11-30");
    for (const field of ["history", "origin", "mergedEnd", "mergedFrom"])
      expect(page.result.entries[0]).not.toHaveProperty(field);
    expect(() =>
      reconciliationDetailPage(
        { ledger: state, accounts: [], references: [], today: "2026-11-30" },
        item.id,
      ),
    ).toThrow(expect.objectContaining({ code: "notFound" }));
  });
});

import { describe, expect, it } from "vitest";
import {
  applyBatch,
  insertEntry,
  linkTransfer,
  removeEntry,
  removeLabel,
  restoreEntry,
  saveRate,
  undoBatch,
  unlinkTransfer,
  updateEntry,
} from "@/modules/transactions/commands/ledger";
import {
  emptyLedgerState,
  entryFromRecord,
  entryToRecord,
  type EntryDetails,
  type LedgerState,
  type RemovedEntry,
} from "@/modules/transactions/domain/ledger";
import { ledgerQuery } from "@/modules/transactions/read-models/query";

const tenantId = "11111111-1111-4111-8111-111111111111";
const account = "22222222-2222-4222-8222-222222222222";
const other = "33333333-3333-4333-8333-333333333333";
let counter = 0;
const context = {
  now: "2026-11-12T10:00:00.000Z",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const details = (overrides: Partial<EntryDetails> = {}): EntryDetails => ({
  kind: "expense",
  amount: "10.00",
  currency: "BRL",
  accountId: account,
  destinationAccountId: null,
  date: "2026-11-02",
  destinationDate: null,
  description: "Compra sintética",
  payee: "Loja",
  notes: "",
  categoryId: null,
  tagIds: [],
  status: "posted",
  ...overrides,
});
const state = (): LedgerState => structuredClone(emptyLedgerState());
const insert = (
  draft: LedgerState,
  overrides: Partial<EntryDetails> = {},
  requestId = context.newId(),
) =>
  insertEntry(
    draft,
    { tenantId, requestId, details: details(overrides), payment: null },
    context,
  );

describe("ledger entry commands", () => {
  it("records a movement with its origin and first revision, once per request", () => {
    const draft = state();
    const requestId = context.newId();
    const entry = insert(draft, { amount: "0.01" }, requestId);
    expect(entry).toMatchObject({
      amount: "0.01",
      version: 1,
      origin: { type: "manual", recordedAt: context.now },
    });
    expect(draft.entries[0]!.history).toEqual([
      {
        version: 1,
        recordedAt: context.now,
        details: details({ amount: "0.01" }),
      },
    ]);
    expect(insert(draft, { amount: "0.01" }, requestId)).toEqual(entry);
    expect(draft.entries).toHaveLength(1);
    expect(() => insert(draft, { amount: "0.02" }, requestId)).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
  });

  it("refuses unknown categories and tags", () => {
    expect(() =>
      insert(state(), { categoryId: "44444444-4444-4444-8444-444444444444" }),
    ).toThrowError(expect.objectContaining({ code: "notFound" }));
    expect(() =>
      insert(state(), { tagIds: ["44444444-4444-4444-8444-444444444444"] }),
    ).toThrowError(expect.objectContaining({ code: "notFound" }));
  });

  it("never lets card payments exceed what the invoice owes, to the cent", () => {
    const draft = state();
    const pay = (amount: string) =>
      insertEntry(
        draft,
        {
          tenantId,
          requestId: context.newId(),
          details: details({
            amount,
            categoryId: null,
            cardPayment: { cardId: other, cycle: "2026-11" },
          } as Partial<EntryDetails>),
          payment: { cardId: other, cycle: "2026-11", invoiceTotal: "100.00" },
        },
        context,
      );
    pay("99.99");
    expect(() => pay("0.02")).toThrowError(
      expect.objectContaining({ code: "invalid" }),
    );
    expect(pay("0.01")).toMatchObject({ amount: "0.01" });
  });

  it("edits as a manual revision, clears optional fields and names a stale entry", () => {
    const draft = state();
    const entry = insert(draft, { splits: null });
    const edited = updateEntry(
      draft,
      { id: entry.id, version: 1, details: details({ amount: "12.34" }) },
      context,
    );
    expect(edited).toMatchObject({
      amount: "12.34",
      version: 2,
      ruleExempt: true,
    });
    expect(draft.entries[0]!.history).toHaveLength(2);
    expect(() =>
      updateEntry(
        draft,
        { id: entry.id, version: 1, details: details() },
        context,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "conflict",
        subject: { collection: "ledger.entries", id: entry.id },
      }),
    );
    expect(() =>
      updateEntry(
        draft,
        { id: entry.id, version: 2, details: details({ kind: "income" }) },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
  });

  it("asks confirmation before touching a conciliated entry, then leaves the conciliation", () => {
    const draft = state();
    const entry = insert(draft);
    draft.entries[0]!.reconciliationId = other;
    expect(() => removeEntry(draft, { id: entry.id, version: 1 })).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
    updateEntry(
      draft,
      {
        id: entry.id,
        version: 1,
        details: details(),
        confirmReconciled: true,
      },
      context,
    );
    expect(draft.entries[0]!.reconciliationId).toBeNull();
    expect(removeEntry(draft, { id: entry.id, version: 2 })).toEqual({
      id: entry.id,
    });
    expect(draft.entries).toEqual([]);
  });
});

describe("restoring a removed entry", () => {
  const removedAt = "2026-11-12T10:00:05.000Z";
  const attachment = (entryId: string) => ({
    id: context.newId(),
    version: 1,
    entryId,
    fileName: "recibo-sintetico.pdf",
    contentType: "application/pdf",
    size: 10,
    objectKey: "chave-sintetica",
    recordedAt: context.now,
  });
  /** Removes as the storage does: what left is what the tombstone keeps. */
  const remove = (draft: LedgerState, id: string): RemovedEntry => {
    const entry = structuredClone(draft.entries.find((e) => e.id === id)!);
    const attachments = draft.attachments.filter((a) => a.entryId === id);
    removeEntry(draft, { id, version: entry.version, confirmReconciled: true });
    return { entry, attachments, removedAt };
  };
  const conflict = expect.objectContaining({ code: "conflict" });

  it("brings back the same record with its attachments, two versions ahead, and only once", () => {
    const draft = state();
    const { id } = insert(draft);
    draft.attachments.push(attachment(id));
    const before = structuredClone(draft);
    const removed = remove(draft, id);
    const restored = restoreEntry(draft, { id, version: 1 }, removed);
    expect(restored.version).toBe(3);
    expect(draft).toEqual({
      ...before,
      entries: [{ ...before.entries[0]!, version: 3 }],
    });
    expect(restoreEntry(draft, { id, version: 1 }, removed)).toEqual(restored);
    expect(draft.entries).toHaveLength(1);
    expect(draft.attachments).toHaveLength(1);
    // Edited since: a late repetition does not answer for another version.
    updateEntry(draft, { id, version: 3, details: details() }, context);
    expect(() => restoreEntry(draft, { id, version: 1 }, removed)).toThrowError(
      conflict,
    );
  });

  it("refuses another version and an entry the tenant never removed", () => {
    const draft = state();
    const { id } = insert(draft);
    const removed = remove(draft, id);
    expect(() => restoreEntry(draft, { id, version: 2 }, removed)).toThrowError(
      conflict,
    );
    expect(() => restoreEntry(draft, { id, version: 1 }, null)).toThrowError(
      expect.objectContaining({ code: "notFound" }),
    );
    expect(draft.entries).toEqual([]);
  });

  it("does not come back without its category", () => {
    const draft = state();
    const categoryId = context.newId();
    draft.labels.push({
      id: categoryId,
      name: "Casa sintética",
      type: "category",
      icon: "home",
      parentId: null,
      version: 1,
    });
    const { id } = insert(draft, { categoryId });
    const removed = remove(draft, id);
    draft.labels = [];
    expect(() => restoreEntry(draft, { id, version: 1 }, removed)).toThrowError(
      conflict,
    );
  });

  it("does not come back when its place was taken: source, invoice payment or adjustment", () => {
    const imported = state();
    const { id } = insert(imported);
    imported.entries[0]!.origin.externalId = "linha-sintetica";
    const line = remove(imported, id);
    insert(imported);
    imported.entries[0]!.origin.externalId = "linha-sintetica";
    expect(() => restoreEntry(imported, { id, version: 1 }, line)).toThrowError(
      conflict,
    );

    const cardPayment = { cardId: other, cycle: "2026-11" };
    const paid = state();
    const first = insert(paid, { cardPayment }).id;
    const payment = remove(paid, first);
    insert(paid, { cardPayment });
    paid.entries[0]!.origin.recordedAt = "2026-11-12T10:00:06.000Z";
    expect(() =>
      restoreEntry(paid, { id: first, version: 1 }, payment),
    ).toThrowError(conflict);

    const adjusted = state();
    const adjustment = insert(adjusted).id;
    Object.assign(adjusted.entries[0]!.origin, {
      type: "reconciliation",
      batchId: other,
    });
    const difference = remove(adjusted, adjustment);
    adjusted.reconciliations.push({
      id: other,
      adjustmentEntryId: account,
    } as never);
    expect(() =>
      restoreEntry(adjusted, { id: adjustment, version: 1 }, difference),
    ).toThrowError(conflict);
  });

  it("stays conferred only while the conciliation that conferred it is closed", () => {
    for (const status of ["closed", "open"]) {
      const draft = state();
      const { id } = insert(draft);
      draft.entries[0]!.reconciliationId = other;
      const removed = remove(draft, id);
      draft.reconciliations.push({
        id: other,
        status,
        entryIds: status === "closed" ? [id] : [],
      } as never);
      expect(
        restoreEntry(draft, { id, version: 1 }, removed).reconciliationId,
      ).toBe(status === "closed" ? other : null);
    }
  });

  it("keeps the batch change that touched it undoable", () => {
    const draft = state();
    const { id } = insert(draft);
    draft.batches.push({
      id: other,
      version: 1,
      recordedAt: context.now,
      undoneAt: null,
      items: [
        {
          entryId: id,
          versionAfter: 1,
          before: {
            categoryId: null,
            tagIds: [],
            payee: "Antes",
            status: "posted",
          },
        },
      ],
    });
    restoreEntry(draft, { id, version: 1 }, remove(draft, id));
    undoBatch(draft, { batchId: other }, context);
    expect(draft.entries[0]!.payee).toBe("Antes");
  });
});

describe("own transfer commands", () => {
  it("links equal amounts as one transfer and restores the inflow under a new id", () => {
    const draft = state();
    const out = insert(draft, { amount: "50.00" });
    const inn = insert(draft, {
      kind: "income",
      amount: "50.00",
      accountId: other,
      date: "2026-11-03",
    });
    const linked = linkTransfer(
      draft,
      {
        outflowId: out.id,
        inflowId: inn.id,
        outflowVersion: 1,
        inflowVersion: 1,
      },
      context,
    );
    expect(linked).toMatchObject({
      kind: "transfer",
      destinationAccountId: other,
      destinationDate: "2026-11-03",
      destinationAmount: null,
      version: 2,
    });
    expect(draft.entries.map((entry) => entry.id)).toEqual([out.id]);
    const { outflow, inflow } = unlinkTransfer(
      draft,
      { id: out.id, tenantId },
      context,
    );
    expect(outflow).toMatchObject({
      kind: "expense",
      amount: "50.00",
      version: 3,
    });
    expect(inflow).toMatchObject({
      kind: "income",
      amount: "50.00",
      accountId: other,
    });
    expect(inflow.id).not.toBe(inn.id);
  });

  it("keeps the destination amount between currencies and refuses unequal amounts in one", () => {
    const draft = state();
    const out = insert(draft, { amount: "100.00" });
    const usd = insert(draft, {
      kind: "income",
      amount: "18.37",
      currency: "USD",
      accountId: other,
    });
    expect(
      linkTransfer(
        draft,
        {
          outflowId: out.id,
          inflowId: usd.id,
          outflowVersion: 1,
          inflowVersion: 1,
        },
        context,
      ),
    ).toMatchObject({ destinationAmount: "18.37", destinationCurrency: "USD" });
    const second = state();
    const a = insert(second, { amount: "10.00" });
    const b = insert(second, {
      kind: "income",
      amount: "10.01",
      accountId: other,
    });
    expect(() =>
      linkTransfer(
        second,
        {
          outflowId: a.id,
          inflowId: b.id,
          outflowVersion: 1,
          inflowVersion: 1,
        },
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
  });
});

describe("batch, label and rate commands", () => {
  it("applies a batch to changed entries only, and undoes it unless edited since", () => {
    const draft = state();
    const first = insert(draft);
    const second = insert(draft, { payee: "Outra" });
    const requestId = context.newId();
    expect(
      applyBatch(
        draft,
        {
          requestId,
          items: [
            { id: first.id, version: 1 },
            { id: second.id, version: 1 },
          ],
          change: { payee: "Outra" },
        },
        context,
      ),
    ).toEqual({ batchId: requestId, affected: 1 });
    expect(undoBatch(draft, { batchId: requestId }, context)).toEqual({
      batchId: requestId,
      restored: 1,
    });
    expect(draft.entries[0]).toMatchObject({ payee: "Loja", version: 3 });
    expect(() =>
      undoBatch(draft, { batchId: requestId }, context),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
  });

  it("moves records of a removed category to its replacement as new revisions", () => {
    const draft = state();
    draft.labels.push(
      {
        id: account,
        version: 1,
        name: "Mercado",
        type: "category",
        parentId: null,
        icon: "shopping",
      },
      {
        id: other,
        version: 1,
        name: "Casa",
        type: "category",
        parentId: null,
        icon: "home",
      },
    );
    insert(draft, { categoryId: account });
    expect(
      removeLabel(
        draft,
        { id: account, version: 1, replacementId: other },
        context,
      ),
    ).toEqual({ id: account, affected: 1 });
    expect(draft.entries[0]).toMatchObject({ categoryId: other, version: 2 });
    expect(draft.labels.map((label) => label.id)).toEqual([other]);
  });

  it("keeps one rate per currency and day and refuses non-positive rates", () => {
    const draft = state();
    const rate = {
      currency: "USD" as const,
      date: "2026-11-01",
      rate: "5.4321",
      source: "Sintética",
    };
    const saved = saveRate(draft, rate, context);
    saveRate(draft, { ...rate, rate: "5.5000" }, context);
    expect(draft.rates).toEqual([{ ...saved, rate: "5.5000" }]);
    expect(() => saveRate(draft, { ...rate, rate: "0" }, context)).toThrowError(
      expect.objectContaining({ code: "invalid" }),
    );
  });
});

describe("entry record codec and movements read model", () => {
  it("keeps split values apart from the readable parts and restores them exactly", () => {
    const draft = state();
    draft.labels.push({
      id: other,
      version: 1,
      name: "Mercado",
      type: "category",
      parentId: null,
      icon: "shopping",
    });
    insert(draft, {
      amount: "10.00",
      splits: [
        { categoryId: other, amount: "3.33", note: "A" },
        { categoryId: null, amount: "6.67", note: "B" },
      ],
    } as Partial<EntryDetails>);
    const entry = draft.entries[0]!;
    const record = entryToRecord(entry);
    expect(record).not.toHaveProperty("tenantId");
    expect(JSON.stringify(record.splits)).not.toContain("3.33");
    expect(Object.values(record.splitAmounts!)).toEqual(["3.33", "6.67"]);
    expect(entryFromRecord(record, tenantId)).toEqual(entry);
  });

  it("totals only the legs of selected accounts and refuses unknown filters", () => {
    const draft = state();
    insert(draft, { amount: "0.10" });
    insert(draft, { amount: "0.20", accountId: other });
    insert(draft, { kind: "income", amount: "1.00" });
    const accounts = [
      { id: account, institutionId: null, nickname: "Conta A" },
      { id: other, institutionId: null, nickname: "Conta B" },
    ];
    const result = ledgerQuery(draft, accounts, {
      accountId: account,
    } as never);
    expect(result.entries).toHaveLength(2);
    expect(result.accountNames).toEqual(["Conta A"]);
    expect(result.totals).toMatchObject({ income: "1.00", expense: "0.10" });
    expect(() =>
      ledgerQuery(draft, accounts, {
        accountId: "55555555-5555-4555-8555-555555555555",
      } as never),
    ).toThrowError(expect.objectContaining({ code: "notFound" }));
  });
});

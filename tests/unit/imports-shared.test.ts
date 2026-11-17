import { describe, expect, it } from "vitest";
import {
  commitStatement,
  reprocessBatch,
} from "@/modules/imports/commands/imports";
import type { ParsedLine } from "@/modules/imports/domain/parsers";
import {
  importBatches,
  importsPage,
  incompleteImports,
} from "@/modules/imports/read-models/imports";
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
const line = (
  n: number,
  amount: string | null,
  date: string | null = "2026-11-05",
  reason: string | null = null,
): ParsedLine => ({
  line: n,
  raw: [],
  date,
  amount,
  description: `Linha sintética ${n}`,
  payee: "",
  externalId: null,
  reason,
});
const commit = (
  state: LedgerState,
  lines: ParsedLine[],
  decide: Map<number, "import" | "skip"> = new Map(),
  requestId = context.newId(),
) =>
  commitStatement(
    state,
    {
      requestId,
      source: {
        format: "csv",
        fileName: "extrato.csv",
        content: "x",
        target: { type: "account", id: account },
        options: {} as never,
      },
      lines,
      accountId: account,
      currency: "BRL",
      referenceDate: null,
      decide,
      tenantId,
    },
    context,
  );

describe("statement import commands", () => {
  it("imports new lines with exact signs, keeps rejected ones and repeats nothing", () => {
    const state = structuredClone(emptyLedgerState());
    const requestId = context.newId();
    const batch = commit(
      state,
      [
        line(1, "-0.01"),
        line(2, "1234.56"),
        line(3, null, null, "invalidDate"),
      ],
      new Map(),
      requestId,
    );
    expect(batch.counts).toMatchObject({ imported: 2, rejected: 1 });
    expect(state.entries.map((e) => [e.kind, e.amount])).toEqual([
      ["expense", "0.01"],
      ["income", "1234.56"],
    ]);
    expect(commit(state, [], new Map(), requestId)).toEqual(batch);
    // The same file again: every line is recognized.
    expect(
      commit(state, [line(1, "-0.01"), line(2, "1234.56")]).counts,
    ).toMatchObject({ imported: 0, duplicate: 2 });
  });

  it("imports a possible duplicate of a manual movement only when told to", () => {
    const state = structuredClone(emptyLedgerState());
    insertEntry(
      state,
      {
        tenantId,
        requestId: context.newId(),
        payment: null,
        details: {
          kind: "expense",
          amount: "50.00",
          currency: "BRL",
          accountId: account,
          destinationAccountId: null,
          date: "2026-11-04",
          destinationDate: null,
          description: "Manual",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
        },
      },
      context,
    );
    expect(commit(state, [line(1, "-50.00")]).counts).toMatchObject({
      skipped: 1,
      imported: 0,
    });
    expect(
      commit(state, [line(1, "-50.00", "2026-11-06")], new Map([[1, "import"]]))
        .counts,
    ).toMatchObject({ imported: 1 });
  });

  it("imports a corrected line once, and keeps a zero correction rejected", () => {
    const state = structuredClone(emptyLedgerState());
    const batch = commit(state, [line(1, null, "2026-11-05", "invalidAmount")]);
    const fix = (amount: string) =>
      reprocessBatch(
        state,
        {
          id: batch.id,
          corrections: [
            { line: 1, date: "2026-11-05", amount, description: "Corrigida" },
          ],
          currency: "BRL",
          tenantId,
        },
        context,
      );
    expect(fix("0,00").counts).toMatchObject({ rejected: 1 });
    expect(fix("-12,34").counts).toMatchObject({ imported: 1, rejected: 0 });
    expect(state.entries.at(-1)).toMatchObject({
      kind: "expense",
      amount: "12.34",
    });
    expect(() => fix("-12,34")).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
  });
});

describe("import read models", () => {
  it("lists batches newest first and the ones still needing correction", () => {
    const state = structuredClone(emptyLedgerState());
    commit(state, [line(1, "-1.00")]);
    commit(state, [line(1, null, null, "invalidDate")]);
    state.imports[1]!.recordedAt = "2026-11-13T10:00:00.000Z";
    expect(importBatches(state.imports).map((b) => b.id)).toEqual([
      state.imports[1]!.id,
      state.imports[0]!.id,
    ]);
    expect(incompleteImports(state.imports)).toEqual([
      expect.objectContaining({ id: state.imports[1]!.id, rejected: 1 }),
    ]);
  });
});

describe("imports screen", () => {
  it("keeps only the accounts and cards the batches name, newest batch first", () => {
    const batch = (
      id: string,
      type: "account" | "card",
      target: string,
      at: string,
    ) => ({
      id,
      version: 1,
      target: { type, id: target },
      format: "csv" as const,
      fileName: `${id}.csv`,
      recordedAt: at,
      options: {},
      counts: { imported: 1, duplicate: 0, rejected: 0, skipped: 0 },
      rows: [],
    });
    const destination = (id: string) => ({
      id,
      nickname: `Destino ${id}`,
      institutionId: null,
      archived: false,
    });
    const page = importsPage(
      importBatches([
        batch("old", "account", "a1", "2026-11-01T10:00:00.000Z"),
        batch("new", "card", "c1", "2026-11-09T10:00:00.000Z"),
      ] as never),
      [destination("a1"), destination("a2")],
      [destination("c1"), destination("c2")],
    );
    expect(page.batches.map((item) => item.id)).toEqual(["new", "old"]);
    expect(page.accounts).toEqual([
      { id: "a1", nickname: "Destino a1", institutionId: null },
    ]);
    expect(page.cards).toEqual([
      { id: "c1", nickname: "Destino c1", institutionId: null },
    ]);
    expect(Object.keys(page.batches[0]!)).not.toContain("rejected");
  });
});

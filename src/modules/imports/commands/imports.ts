import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { importCharges } from "@/modules/cards/commands/cards";
import type { CardsState } from "@/modules/cards/domain/card";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { entryCapacity } from "@/modules/transactions/commands/ledger";
import {
  Money,
  applyRule,
  matchingRule,
  normalized,
  type Entry,
  type EntryDetails,
  type ImportBatch,
  type ImportRow,
  type ImportRowStatus,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import type { correction, source } from "../contracts/validation";
import { savedCsvOptions } from "../domain/csv-layout";
import {
  parseAmount,
  fingerprints,
  installmentOf,
  type ParsedLine,
} from "../domain/parsers";

type Context = Pick<CommandContext, "now" | "newId">;
type Source = z.infer<typeof source>;

export const maxLines = 5000;
const dayNumber = (value: string) =>
  Math.round(new Date(`${value}T00:00:00Z`).getTime() / 86_400_000);
const emptyCounts = (): Record<ImportRowStatus, number> => ({
  imported: 0,
  duplicate: 0,
  skipped: 0,
  rejected: 0,
});
export type Classified = ParsedLine & {
  fingerprint: string | null;
  state: "new" | "duplicate" | "possibleDuplicate" | "rejected";
  /** Existing manual record that may be the same movement; only the user can decide. */
  match: { id: string; date: string; description: string } | null;
  beforeReference: boolean;
};

export function knownFingerprints(state: LedgerState) {
  const known = new Set<string>();
  for (const batch of state.imports)
    for (const row of batch.rows)
      if (row.fingerprint && row.status === "imported")
        known.add(row.fingerprint);
  for (const entry of state.entries) {
    if (entry.origin.externalId) known.add(entry.origin.externalId);
    if (entry.mergedEnd?.origin.externalId)
      known.add(entry.mergedEnd.origin.externalId);
  }
  return known;
}

export function classifyLines(
  lines: readonly ParsedLine[],
  scope: string,
  state: LedgerState,
  accountId: string | null,
  referenceDate: string | null,
): Classified[] {
  const known = knownFingerprints(state);
  const prints = fingerprints(lines, scope);
  // By day: a file of thousands of lines must not compare each one with the whole history.
  const manual = new Map<number, { entry: Entry; order: number }[]>();
  for (const [order, entry] of state.entries.entries()) {
    if (entry.accountId !== accountId || entry.origin.externalId) continue;
    const day = dayNumber(entry.date);
    manual.set(day, [...(manual.get(day) ?? []), { entry, order }]);
  }
  const near = (date: string) =>
    [-2, -1, 0, 1, 2]
      .flatMap((apart) => manual.get(dayNumber(date) + apart) ?? [])
      .sort((a, b) => a.order - b.order)
      .map((item) => item.entry);
  return lines.map((line, index) => {
    const fingerprint = prints[index] ?? null;
    if (line.reason)
      return {
        ...line,
        fingerprint,
        state: "rejected",
        match: null,
        beforeReference: false,
      };
    if (fingerprint && known.has(fingerprint))
      return {
        ...line,
        fingerprint,
        state: "duplicate",
        match: null,
        beforeReference: false,
      };
    const value = new Money(line.amount!);
    const match = near(line.date!).find(
      (entry) =>
        new Money(entry.amount).eq(value.abs()) &&
        (value.isNegative()
          ? entry.kind === "expense"
          : entry.kind === "income"),
    );
    return {
      ...line,
      fingerprint,
      state: match ? "possibleDuplicate" : "new",
      match: match
        ? { id: match.id, date: match.date, description: match.description }
        : null,
      beforeReference: !!referenceDate && line.date! < referenceDate,
    };
  });
}

export function entryFrom(
  row: Pick<ParsedLine, "date" | "amount" | "description" | "payee">,
  accountId: string,
  currency: EntryDetails["currency"],
  batchId: string,
  fingerprint: string | null,
  tenantId: string,
  state: LedgerState,
  recordedAt: string,
  newId: () => string,
): Entry {
  const value = new Money(row.amount!);
  const provided: EntryDetails = {
    kind: value.isNegative() ? "expense" : "income",
    amount: value.abs().toFixed(2),
    currency,
    accountId,
    destinationAccountId: null,
    date: row.date!,
    destinationDate: null,
    description: row.description,
    payee: row.payee,
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
  };
  const rule = matchingRule(state.rules, provided);
  const details = rule ? applyRule(rule, provided) : provided;
  return {
    ...details,
    id: newId(),
    tenantId,
    version: 1,
    ruleId: rule?.id ?? null,
    origin: {
      type: "import",
      recordedAt,
      // The original keeps the file's own text, even when a rule renames the establishment.
      original: structuredClone(provided),
      batchId,
      externalId: fingerprint,
    },
    history: [{ version: 1, recordedAt, details: structuredClone(details) }],
  };
}

export function importRow(
  line: Classified,
  status: ImportRowStatus,
  recordId: string | null,
  reason: string | null,
): ImportRow {
  return {
    line: line.line,
    raw: line.raw,
    date: line.date,
    amount: line.amount,
    description: line.description,
    payee: line.payee,
    fingerprint: line.fingerprint,
    status,
    reason,
    recordId,
  };
}

export function countRows(rows: readonly ImportRow[]) {
  const counts = emptyCounts();
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

/** CSV choices are kept with the file's layout, so the next file like it starts from them. */
const batchOptions = ({ content, options }: Source) =>
  options ? savedCsvOptions(content, options) : {};

export function presentBatch(batch: ImportBatch) {
  return {
    ...batch,
    rows: undefined,
    rejected: batch.rows.filter((row) => row.status === "rejected"),
  };
}

/**
 * Publishes an account statement. Rejected lines stay in the batch for correction; accepted ones
 * are kept, and a possible duplicate is only imported when the person says so.
 */
export function commitStatement(
  state: LedgerState,
  input: {
    requestId: string;
    source: Source;
    lines: readonly ParsedLine[];
    accountId: string;
    currency: EntryDetails["currency"];
    referenceDate: string | null;
    decide: ReadonlyMap<number, "import" | "skip">;
    tenantId: string;
  },
  context: Context,
) {
  const done = state.imports.find((batch) => batch.id === input.requestId);
  if (done) return presentBatch(done);
  const rows = classifyLines(
    input.lines,
    input.source.target.id,
    state,
    input.accountId,
    input.referenceDate,
  );
  const recordedAt = context.now;
  const out: ImportRow[] = [];
  for (const line of rows) {
    const choice = input.decide.get(line.line);
    if (line.state === "rejected") {
      out.push(importRow(line, "rejected", null, line.reason));
      continue;
    }
    if (line.state === "duplicate") {
      out.push(importRow(line, "duplicate", null, "alreadyImported"));
      continue;
    }
    // A possible duplicate is only imported when the user says so.
    if (
      choice === "skip" ||
      (line.state === "possibleDuplicate" && choice !== "import")
    ) {
      out.push(importRow(line, "skipped", null, "userSkipped"));
      continue;
    }
    if (state.entries.length >= entryCapacity)
      throw new ApplicationFailure("capacity");
    const entry = entryFrom(
      line,
      input.accountId,
      input.currency,
      input.requestId,
      line.fingerprint,
      input.tenantId,
      state,
      recordedAt,
      context.newId,
    );
    state.entries.push(entry);
    out.push(importRow(line, "imported", entry.id, null));
  }
  const batch: ImportBatch = {
    id: input.requestId,
    version: 0,
    target: { type: "account", id: input.source.target.id },
    format: input.source.format,
    fileName: input.source.fileName,
    recordedAt,
    options: batchOptions(input.source),
    counts: countRows(out),
    rows: out,
  };
  state.imports.push(batch);
  return presentBatch(batch);
}

/**
 * Publishes a card statement: its lines become charges of the invoice and the batch records them,
 * together. Charges carry their fingerprint, so the same line never enters twice.
 */
export function importCardStatement(
  cards: CardsState,
  ledger: LedgerState,
  input: {
    requestId: string;
    cardId: string;
    cycle: string;
    source: Source;
    lines: readonly ParsedLine[];
    decide: ReadonlyMap<number, "import" | "skip">;
  },
  context: Context,
) {
  const done = ledger.imports.find((batch) => batch.id === input.requestId);
  if (done) return presentBatch(done);
  const { cardId, cycle } = input;
  const rows = classifyLines(input.lines, cardId, ledger, null, null);
  const accepted = rows.filter(
    (line) => line.state === "new" && input.decide.get(line.line) !== "skip",
  );
  const created = importCharges(
    cards,
    {
      cardId,
      lines: accepted.map((line) => {
        const value = new Money(line.amount!);
        const plan = installmentOf(line.description);
        return {
          externalId: line.fingerprint!,
          date: line.date!,
          description: line.description,
          merchant: line.payee,
          amount: value.abs().toFixed(2),
          // Lines are normalized so money out is negative. Statements that list purchases as
          // positive values use `invertSign`, which the import screen turns on for cards.
          credit: !value.isNegative(),
          cycle,
          installments: plan?.of ?? 1,
          installmentNumber: plan?.number ?? null,
        };
      }),
    },
    context,
  );
  const out = rows.map((line) =>
    line.state === "rejected"
      ? importRow(line, "rejected", null, line.reason)
      : line.state === "duplicate"
        ? importRow(line, "duplicate", null, "alreadyImported")
        : created.has(line.fingerprint ?? "")
          ? importRow(
              line,
              "imported",
              created.get(line.fingerprint!) ?? null,
              null,
            )
          : importRow(line, "skipped", null, "userSkipped"),
  );
  const batch: ImportBatch = {
    id: input.requestId,
    version: 0,
    target: { type: "card", id: cardId },
    format: input.source.format,
    fileName: input.source.fileName,
    recordedAt: context.now,
    options: { ...batchOptions(input.source), cycle },
    counts: countRows(out),
    rows: out,
  };
  ledger.imports.push(batch);
  return presentBatch(batch);
}

/** Corrected lines enter the same batch; lines already imported are never touched. */
export function reprocessBatch(
  state: LedgerState,
  input: {
    id: string;
    corrections: readonly z.infer<typeof correction>[];
    currency: EntryDetails["currency"];
    tenantId: string;
  },
  context: Context,
) {
  const batch = state.imports.find((item) => item.id === input.id);
  if (!batch) throw new ApplicationFailure("notFound");
  const known = knownFingerprints(state);
  const recordedAt = context.now;
  for (const fix of input.corrections) {
    const row = batch.rows.find((item) => item.line === fix.line);
    if (!row) throw new ApplicationFailure("notFound");
    if (row.status !== "rejected") throw new ApplicationFailure("conflict");
    const amount = parseAmount(
      fix.amount,
      fix.amount.includes(",") ? "," : ".",
    );
    if (amount === null || new Money(amount).isZero()) {
      row.date = fix.date;
      row.description = fix.description;
      row.reason = "invalidAmount";
      continue;
    }
    // Identified by content, not by batch: the same fix in a repeated file must not duplicate.
    const fingerprint = `fix:${batch.target.id}:${fix.date}:${amount}:${normalized(fix.description)}`;
    if (known.has(fingerprint)) {
      Object.assign(row, {
        date: fix.date,
        amount,
        description: fix.description,
        status: "duplicate",
        reason: "alreadyImported",
        fingerprint,
      });
      continue;
    }
    known.add(fingerprint);
    if (state.entries.length >= entryCapacity)
      throw new ApplicationFailure("capacity");
    const entry = entryFrom(
      {
        date: fix.date,
        amount,
        description: fix.description,
        payee: row.payee,
      },
      batch.target.id!,
      input.currency,
      input.id,
      fingerprint,
      input.tenantId,
      state,
      recordedAt,
      context.newId,
    );
    state.entries.push(entry);
    Object.assign(row, {
      date: fix.date,
      amount,
      description: fix.description,
      status: "imported",
      reason: null,
      recordId: entry.id,
      fingerprint,
    });
  }
  batch.counts = countRows(batch.rows);
  return presentBatch(batch);
}

/** Investment operations from a broker file are recorded like any other file. */
export function recordOperationsImport(
  state: LedgerState,
  input: {
    requestId: string;
    accountId: string;
    fileName: string;
    options: Record<string, unknown>;
    rows: readonly {
      line: number;
      date: string | null;
      ticker: string;
      externalId: string;
      status: string;
      reason: string | null;
    }[];
  },
  context: Pick<CommandContext, "now">,
) {
  if (state.imports.some((batch) => batch.id === input.requestId)) return;
  const rows: ImportRow[] = input.rows.map((row) => ({
    line: row.line,
    raw: [],
    date: row.date,
    amount: null,
    description: row.ticker,
    payee: "",
    fingerprint: row.externalId,
    status:
      row.status === "new"
        ? "imported"
        : row.status === "duplicate"
          ? "duplicate"
          : "rejected",
    reason: row.status === "duplicate" ? "alreadyImported" : row.reason,
    recordId: null,
  }));
  state.imports.push({
    id: input.requestId,
    version: 0,
    target: { type: "operations", id: input.accountId },
    format: "csv",
    fileName: input.fileName,
    recordedAt: context.now,
    options: input.options,
    counts: countRows(rows),
    rows,
  });
}

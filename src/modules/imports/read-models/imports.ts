import {
  matchingRule,
  type ImportBatch,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import { presentBatch, type Classified } from "../commands/imports";
import type { SavedCsvOptions } from "../domain/csv-layout";
import { amountFromRaw, type OfxStatement } from "../domain/parsers";

/** What a file would do, without writing anything; the first 500 lines are shown. */
export function importPreview(
  rows: readonly Classified[],
  statement: Pick<OfxStatement, "currency" | "balance">,
  state: Pick<LedgerState, "rules">,
  accountId: string | null,
  currency: string,
) {
  const count = (value: Classified["state"]) =>
    rows.filter((row) => row.state === value).length;
  return {
    rows: rows.slice(0, 500).map(({ raw, ...row }) => {
      void raw;
      const rule = accountId
        ? matchingRule(state.rules, {
            description: row.description,
            payee: row.payee,
            accountId,
            kind: "expense",
          })
        : undefined;
      return { ...row, ruleName: rule?.name ?? null };
    }),
    totalLines: rows.length,
    counts: {
      new: count("new"),
      duplicate: count("duplicate"),
      possibleDuplicate: count("possibleDuplicate"),
      rejected: count("rejected"),
      beforeReference: rows.filter((row) => row.beforeReference).length,
    },
    /** The file's currency differs from the account: nothing is converted silently. */
    currencyMismatch: !!statement.currency && statement.currency !== currency,
    statementBalance: statement.balance,
  };
}

/** Every batch, newest first, without its rows. */
export function importBatches(imports: readonly ImportBatch[]) {
  return [...imports]
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .map((batch) => presentBatch(batch));
}

export interface RememberedLayout {
  target: { type: ImportBatch["target"]["type"]; id: string };
  options: SavedCsvOptions;
}
const layoutsPerTarget = 5;
/**
 * How each destination's CSV files were read, newest first and once per layout: one account may
 * receive files from two places. A file that gave no line teaches nothing.
 */
export function rememberedLayouts(
  imports: readonly Pick<
    ImportBatch,
    "target" | "format" | "options" | "counts" | "recordedAt"
  >[],
): RememberedLayout[] {
  const seen = new Set<string>();
  const perTarget = new Map<string, number>();
  return [...imports]
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .flatMap(({ target, format, options, counts }) => {
      if (format !== "csv" || !target.id || !options.layout) return [];
      if (counts.imported + counts.duplicate === 0) return [];
      const place = `${target.type}:${target.id}`;
      const key = `${place}:${JSON.stringify(options.layout)}`;
      const kept = perTarget.get(place) ?? 0;
      if (seen.has(key) || kept >= layoutsPerTarget) return [];
      seen.add(key);
      perTarget.set(place, kept + 1);
      return [
        {
          target: { type: target.type, id: target.id },
          options: options as unknown as SavedCsvOptions,
        },
      ];
    });
}

type Destination = {
  id: string;
  nickname: string;
  institutionId: string | null;
  currency?: string;
};

/**
 * The imports screen: each batch's summary, newest first, with only the accounts and cards the
 * batches name, so the list shows each destination's identity.
 */
export function importsPage(
  batches: ReturnType<typeof importBatches>,
  accounts: readonly Destination[],
  cards: readonly Destination[],
) {
  const named = (card: boolean) =>
    new Set(
      batches
        .filter((batch) => (batch.target.type === "card") === card)
        .map((batch) => batch.target.id)
        .filter((id): id is string => id !== null),
    );
  const pick =
    (ids: Set<string>) =>
    ({ id, nickname, institutionId }: Destination) =>
      ids.has(id) ? [{ id, nickname, institutionId }] : [];
  return {
    batches: batches.map(
      ({ id, target, format, fileName, recordedAt, counts }) => ({
        id,
        target,
        format,
        fileName,
        recordedAt,
        counts,
      }),
    ),
    accounts: accounts.flatMap(pick(named(false))),
    cards: cards.flatMap(pick(named(true))),
  };
}

/** Rows the review queue reports while they remain uncorrected. */
export function incompleteImports(imports: readonly ImportBatch[]) {
  return imports
    .filter((batch) => batch.counts.rejected > 0)
    .map((batch) => ({
      id: batch.id,
      fileName: batch.fileName,
      rejected: batch.counts.rejected,
      recordedAt: batch.recordedAt,
    }));
}

const detailStatuses = ["imported", "duplicate", "skipped"] as const;
/** Lines of one status shown at once on the batch detail. */
export const importLineLimit = 500;

/**
 * One batch's detail: the lines of the chosen status (the first with lines by default), the
 * rejected lines with what the file said, and the destination's identity when it still exists.
 */
export function importDetailPage(
  batch: ImportBatch,
  destinations: {
    accounts: readonly Destination[];
    cards: readonly Destination[];
  },
  query: { status?: string | null; fixed?: string | null },
) {
  const fixedText = query.fixed ?? "";
  const fixed = /^\d+$/u.test(fixedText) ? Number(fixedText) : 0;
  const firstWithLines =
    detailStatuses.find((status) => batch.counts[status] > 0) ?? "imported";
  const status =
    detailStatuses.find((item) => item === query.status) ?? firstWithLines;
  const lines = batch.rows
    .filter((row) => row.status === status)
    .slice(0, importLineLimit)
    .map(
      ({
        line,
        date,
        amount,
        description,
        payee,
        recordId,
        status: rowStatus,
      }) => ({
        line,
        date,
        amount,
        description,
        payee,
        recordId,
        status: rowStatus,
      }),
    );
  const rejected = batch.rows
    .filter((row) => row.status === "rejected")
    .map((row) => ({
      line: row.line,
      raw: row.raw,
      reason: row.reason,
      date: row.date ?? "",
      amount: row.amount ?? amountFromRaw(row.raw, batch.format, batch.options),
      description: row.description,
    }));
  const list =
    batch.target.type === "card" ? destinations.cards : destinations.accounts;
  const target = batch.target.id
    ? list.find((item) => item.id === batch.target.id)
    : undefined;
  return {
    batch: {
      id: batch.id,
      target: batch.target,
      format: batch.format,
      fileName: batch.fileName,
      recordedAt: batch.recordedAt,
      counts: batch.counts,
      lines,
      lineCount: batch.counts[status],
      rejected,
      status,
      fixed,
      cycle:
        typeof batch.options.cycle === "string" ? batch.options.cycle : null,
    },
    target: target
      ? {
          id: target.id,
          nickname: target.nickname,
          currency: target.currency,
          institutionId: target.institutionId,
        }
      : null,
    lineLimit: importLineLimit,
  };
}

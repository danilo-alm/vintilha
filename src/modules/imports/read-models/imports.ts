import {
  matchingRule,
  type ImportBatch,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import { presentBatch, type Classified } from "../commands/imports";
import type { OfxStatement } from "../domain/parsers";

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

type Destination = {
  id: string;
  nickname: string;
  institutionId: string | null;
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

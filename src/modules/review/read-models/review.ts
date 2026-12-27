import {
  differenceResult,
  type BalanceSummary,
} from "@/modules/balances/domain/balance";
import type { incompleteImports } from "@/modules/imports/read-models/imports";
import type { suggestRecurrences } from "@/modules/planning/domain/recurrence";
import {
  duplicateCandidates,
  isCategorized,
  transferCandidates,
  transferKey,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import {
  brief,
  duplicateCopy,
  reviewTypes,
  type ReviewItem,
  type ReviewType,
} from "../domain/review";

/** One queue for what needs a human decision (RF-04); dismissed hypotheses stay out. */
export function reviewItems(sources: {
  state: Pick<LedgerState, "entries" | "dismissals">;
  summaries: readonly BalanceSummary[];
  incomplete: ReturnType<typeof incompleteImports>;
  suggestions: ReturnType<typeof suggestRecurrences>;
}): ReviewItem[] {
  const { state, summaries, incomplete, suggestions } = sources;
  const byId = new Map(state.entries.map((entry) => [entry.id, entry]));
  const items: ReviewItem[] = [];
  for (const entry of state.entries)
    if (
      (entry.kind === "income" || entry.kind === "expense") &&
      !entry.cardPayment &&
      // Hundreds of lines from a bank are categorized together, in the transactions list.
      entry.origin.type !== "import" &&
      !isCategorized(entry)
    )
      items.push({
        key: `uncategorized:${entry.id}`,
        type: "uncategorized",
        signature: "",
        entries: [brief(entry)],
        detail: {},
      });
  for (const match of transferCandidates(state.entries))
    items.push({
      key: transferKey(match),
      type: "transfer-match",
      signature: "",
      entries: [
        brief(byId.get(match.outflowId)!),
        brief(byId.get(match.inflowId)!),
      ],
      detail: { daysApart: match.daysApart },
    });
  for (const duplicate of duplicateCandidates(state.entries))
    items.push({
      key: duplicate.key,
      type: "possible-duplicate",
      signature: "",
      entries: duplicate.entryIds.map((id) => brief(byId.get(id)!)),
      detail: {
        hypothesis: duplicate.hypothesis,
        // Two charges from the bank are settled with the merchant, never by erasing one.
        copyId:
          duplicate.hypothesis === "ingestion"
            ? duplicateCopy(duplicate.entryIds.map((id) => byId.get(id)!))
            : null,
      },
    });
  for (const summary of summaries) {
    const difference = summary.statement?.difference;
    if (difference && differenceResult(difference) !== "matches")
      items.push({
        key: `balance:${summary.accountId}:${summary.statement!.date}`,
        type: "balance-difference",
        signature: difference,
        entries: [],
        detail: {
          accountId: summary.accountId,
          date: summary.statement!.date,
          difference,
        },
      });
    else if (summary.movementsBeforeReference > 0 && summary.reference)
      items.push({
        key: `before-reference:${summary.accountId}`,
        type: "balance-difference",
        signature: String(summary.movementsBeforeReference),
        entries: [],
        detail: {
          accountId: summary.accountId,
          date: summary.reference.date,
          difference: null,
          movements: summary.movementsBeforeReference,
        },
      });
  }
  for (const batch of incomplete)
    items.push({
      key: `import:${batch.id}`,
      type: "import-incomplete",
      signature: String(batch.rejected),
      entries: [],
      detail: {
        batchId: batch.id,
        fileName: batch.fileName,
        rejected: batch.rejected,
      },
    });
  for (const suggestion of suggestions)
    items.push({
      key: `recurrence:${suggestion.key}`,
      type: "recurrence-suggestion",
      signature: suggestion.signature,
      entries: [],
      detail: {
        name: suggestion.name,
        amount: suggestion.amount,
        accountId: suggestion.accountId,
        count: suggestion.count,
        dayOfMonth: suggestion.dayOfMonth,
        /** What the planning knows it by: there it becomes a series or is dismissed. */
        suggestion: suggestion.key,
      },
    });
  const dismissed = new Map(
    state.dismissals.map((item) => [item.key, item.signature]),
  );
  return items.filter((item) => dismissed.get(item.key) !== item.signature);
}

export function reviewCounts(items: readonly ReviewItem[]) {
  const byType = Object.fromEntries(
    reviewTypes.map((type) => [
      type,
      items.filter((item) => item.type === type).length,
    ]),
  ) as Record<ReviewType, number>;
  return { total: items.length, byType };
}

/** What can change a total or hide a real mistake comes before what only tidies up. */
export const reviewOrder: readonly ReviewType[] = [
  "balance-difference",
  "possible-duplicate",
  "transfer-match",
  "import-incomplete",
  "uncategorized",
  "recurrence-suggestion",
];
/** Items shown per group in the overview of every type, and when one type is chosen. */
export const reviewPreviewSize = 6;
export const reviewFullSize = 60;

/**
 * The review screen: the filters with their counts, the groups in {@link reviewOrder} (only the
 * requested type when it is a known one) with the items each shows, and what the cards need to
 * name accounts, open reconciliations and duplicate origins.
 */
export function reviewPage<A extends { id: string }>(
  sources: {
    items: readonly ReviewItem[];
    accounts: readonly A[];
    reconciliations: readonly {
      id: string;
      accountId: string;
      status: string;
    }[];
    entries: readonly {
      id: string;
      origin: { type: "manual" | "import" | "reconciliation" };
    }[];
  },
  requested: string | null = null,
) {
  const { items } = sources;
  const type = reviewTypes.find((item) => item === requested) ?? null;
  const of = (kind: ReviewType) => items.filter((item) => item.type === kind);
  const size = type ? reviewFullSize : reviewPreviewSize;
  return {
    total: items.length,
    type,
    size,
    filters: reviewOrder
      .filter((kind) => of(kind).length > 0 || kind === type)
      .map((kind) => ({ kind, count: of(kind).length })),
    groups: reviewOrder
      .filter((kind) => (!type || kind === type) && of(kind).length > 0)
      .map((kind) => {
        const list = of(kind);
        return { kind, total: list.length, items: list.slice(0, size) };
      }),
    accounts: new Map(sources.accounts.map((item) => [item.id, item])),
    openReconciliations: new Map(
      sources.reconciliations
        .filter((item) => item.status === "open")
        .map((item) => [item.accountId, item.id]),
    ),
    // The queue carries a brief of each entry; its origin only matters for duplicates.
    origins: new Map(
      items.some((item) => item.type === "possible-duplicate")
        ? sources.entries.map((entry) => [entry.id, entry.origin.type] as const)
        : [],
    ),
  };
}

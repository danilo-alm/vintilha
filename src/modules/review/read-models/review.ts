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
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import {
  brief,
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
      key: `transfer:${match.outflowId}:${match.inflowId}`,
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
      detail: { hypothesis: duplicate.hypothesis },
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
        count: suggestion.count,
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

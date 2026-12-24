import type { Charge } from "@/modules/cards/domain/card";
import {
  exceeds,
  positiveAmount,
} from "@/modules/transactions/read-models/amounts";
import { shareOfLargest } from "@/modules/transactions/domain/shares";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import {
  recentSpending,
  type Budget,
  type BudgetFacts,
} from "../domain/budget";
import { budgetEntries, parentsOf } from "./planning";

/** What was already spent, as limits and reserves measure it. */
export function spendingFacts(
  ledger: Pick<LedgerState, "entries" | "labels" | "rates">,
  charges: Charge[],
  today: string,
): BudgetFacts {
  return {
    entries: budgetEntries(ledger.entries, ledger.rates),
    charges,
    // Only months that ended matter here, and expected bills are never spending.
    occurrences: [],
    parents: parentsOf(ledger),
    today,
  };
}

/** The last complete months beside a limit being typed: bar sizes and how many would pass it. */
export function limitReading(
  scope: Pick<Budget, "categoryId" | "cardBase">,
  typed: string,
  facts: BudgetFacts,
) {
  const { months, average } = recentSpending(scope, facts);
  const limit = positiveAmount(typed);
  const share = shareOfLargest([
    ...months,
    ...(limit ? [{ amount: limit }] : []),
  ]);
  return {
    average,
    limit,
    limitShare: limit ? share(limit) : null,
    months: months.map((item) => ({ ...item, share: share(item.amount) })),
    over: limit
      ? months.filter(({ amount }) => exceeds(amount, limit)).length
      : null,
  };
}

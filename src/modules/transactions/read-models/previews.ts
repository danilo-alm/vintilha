import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { batchPreviewSchema } from "../contracts/validation";
import { applyRule, type LedgerState } from "../domain/ledger";
import { batchEffect, ruleTargets } from "../commands/ledger";

/** Previous and next values of every selected record, before a batch change is written. */
export function batchPreview(
  state: Pick<LedgerState, "entries">,
  input: z.infer<typeof batchPreviewSchema>,
) {
  const items = input.ids.map((id) => {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) throw new ApplicationFailure("notFound");
    const next = batchEffect(entry, input.change);
    const changed =
      next.categoryId !== entry.categoryId ||
      next.payee !== entry.payee ||
      next.status !== entry.status ||
      next.tagIds.join() !== entry.tagIds.join();
    return {
      id,
      version: entry.version,
      description: entry.description,
      date: entry.date,
      amount: entry.amount,
      reconciled: !!entry.reconciliationId,
      before: {
        categoryId: entry.categoryId,
        tagIds: entry.tagIds,
        payee: entry.payee,
        status: entry.status,
      },
      after: next,
      changed: changed && !entry.reconciliationId,
    };
  });
  return {
    items,
    affected: items.filter((item) => item.changed).length,
    unchanged: items.filter((item) => !item.changed).length,
  };
}

/** What applying a rule to the history would change; corrected and conciliated records stay out. */
export function ruleImpact(state: LedgerState, ruleId: string) {
  const { rule, targets } = ruleTargets(state, ruleId);
  return {
    items: targets
      .map((entry) => ({
        entry,
        next: applyRule(rule, entry),
      }))
      .filter(
        ({ entry, next }) =>
          next.categoryId !== entry.categoryId ||
          next.payee !== entry.payee ||
          next.tagIds.join() !== entry.tagIds.join(),
      )
      .map(({ entry, next }) => ({
        id: entry.id,
        date: entry.date,
        description: entry.description,
        before: { categoryId: entry.categoryId, payee: entry.payee },
        after: { categoryId: next.categoryId, payee: next.payee },
      })),
  };
}

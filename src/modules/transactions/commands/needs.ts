import type { LedgerState } from "../domain/ledger";

type Small = Exclude<
  keyof LedgerState,
  "entries" | "requests" | "imports" | "entryCount"
>;
/**
 * What one command reads, declared next to it so storage can load and decrypt only that. The
 * command still runs under the tenant lock and decides exactly as with the whole ledger: touching
 * anything not declared here fails, and never looks like an empty or shorter list. A command
 * without a declaration receives everything.
 */
export interface LedgerNeeds {
  /** Collections read whole: few rows, and most without any sealed value. */
  whole?: readonly Small[];
  /** Some entries, by one or more of these reasons. */
  entries?: EntryNeeds;
  /** The command adds an entry, so storage counts how many there are for the limit. */
  entryRoom?: true;
  /** The idempotency record of this request; the entry it created comes with `entries.request`. */
  request?: string;
  /** Only the file with this id; the others stay unread. */
  importBatch?: string;
}
export interface EntryNeeds {
  ids?: readonly string[];
  /** The entry an earlier attempt of this request created. */
  request?: string;
  /** Payments of one invoice. */
  payment?: { cardId: string; cycle: string } | null;
  /** Entries using a category or tag, in the record or in one of its parts. */
  label?: string;
  /** Entries a batch change touched. */
  batch?: string;
  /** Entries conferred by a conciliation. */
  conferredBy?: string;
  /** Entries with a leg on the account of a conciliation, inside its period. */
  periodOf?: string;
}

export const saveLabelNeeds = (): LedgerNeeds => ({ whole: ["labels"] });
export const removeLabelNeeds = (input: { id: string }): LedgerNeeds => ({
  whole: ["labels", "rules"],
  entries: { label: input.id },
});
export const insertEntryNeeds = (input: {
  requestId: string;
  payment: { cardId: string; cycle: string } | null;
}): LedgerNeeds => ({
  whole: ["labels", "rules"],
  request: input.requestId,
  entryRoom: true,
  entries: { request: input.requestId, payment: input.payment },
});
/** Paying an expected occurrence also asks whether the entry linked to it still exists. */
export const payOccurrenceNeeds = (input: {
  requestId: string;
  linkedId: string | undefined;
}): LedgerNeeds => {
  const needs = insertEntryNeeds({ ...input, payment: null });
  return {
    ...needs,
    entries: { ...needs.entries, ids: input.linkedId ? [input.linkedId] : [] },
  };
};
export const updateEntryNeeds = (input: { id: string }): LedgerNeeds => ({
  whole: ["labels"],
  entries: { ids: [input.id] },
});
export const removeEntryNeeds = (input: { id: string }): LedgerNeeds => ({
  whole: ["attachments"],
  entries: { ids: [input.id] },
});
export const applyBatchNeeds = (input: {
  items: readonly { id: string }[];
}): LedgerNeeds => ({
  whole: ["labels", "batches"],
  entries: { ids: input.items.map((item) => item.id) },
});
export const undoBatchNeeds = (input: { batchId: string }): LedgerNeeds => ({
  whole: ["batches"],
  entries: { batch: input.batchId },
});
export const saveRuleNeeds = (): LedgerNeeds => ({
  whole: ["labels", "rules"],
});
export const removeRuleNeeds = (): LedgerNeeds => ({ whole: ["rules"] });
export const viewNeeds = (): LedgerNeeds => ({ whole: ["views"] });
export const rateNeeds = (): LedgerNeeds => ({ whole: ["rates"] });
export const linkTransferNeeds = (input: {
  outflowId: string;
  inflowId: string;
}): LedgerNeeds => ({ entries: { ids: [input.outflowId, input.inflowId] } });
export const unlinkTransferNeeds = (input: { id: string }): LedgerNeeds => ({
  entries: { ids: [input.id] },
});
export const dismissReviewNeeds = (): LedgerNeeds => ({
  whole: ["dismissals"],
});
export const addAttachmentNeeds = (input: {
  entryId: string;
}): LedgerNeeds => ({
  whole: ["attachments"],
  entries: { ids: [input.entryId] },
});
export const removeAttachmentNeeds = (): LedgerNeeds => ({
  whole: ["attachments"],
});
/** Start and remove: conciliations only compare among themselves. */
export const reconciliationNeeds = (): LedgerNeeds => ({
  whole: ["reconciliations"],
});
/** The adjustment is a new entry, so it only counts the others. */
export const adjustReconciliationNeeds = (): LedgerNeeds => ({
  whole: ["reconciliations"],
  entryRoom: true,
  entries: {},
});
export const closeReconciliationNeeds = (input: {
  id: string;
}): LedgerNeeds => ({
  whole: ["reconciliations"],
  entries: { periodOf: input.id },
});
export const reopenReconciliationNeeds = (input: {
  id: string;
}): LedgerNeeds => ({
  whole: ["reconciliations"],
  entries: { conferredBy: input.id },
});
/** The lines of a card statement or broker file were created elsewhere: only the file is new. */
export const recordImportNeeds = (input: {
  requestId: string;
}): LedgerNeeds => ({ importBatch: input.requestId });

import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { entryCapacity } from "@/modules/transactions/commands/ledger";
import {
  presentEntry,
  type Entry,
  type EntryDetails,
  type LedgerState,
  type Reconciliation,
} from "@/modules/transactions/domain/ledger";
import type { startSchema } from "../contracts/validation";
import {
  entriesInPeriod,
  type adjustmentPreview,
} from "../read-models/reconciliations";

const subject = (id: string) =>
  ({ collection: "ledger.reconciliations", id }) as const;
function open(state: LedgerState, id: string, version: number) {
  const item = state.reconciliations.find((r) => r.id === id);
  if (!item) throw new ApplicationFailure("notFound");
  if (item.version !== version)
    throw new ApplicationFailure("conflict", subject(id));
  return item;
}

/** Starts a conference once per request; a closed overlapping period is never conferred twice. */
export function startReconciliation(
  state: LedgerState,
  input: z.infer<typeof startSchema>,
  context: Pick<CommandContext, "now">,
): Reconciliation {
  const { requestId, ...details } = input;
  const done = state.reconciliations.find((r) => r.id === requestId);
  if (done) return done;
  if (
    state.reconciliations.some(
      (r) =>
        r.accountId === details.accountId &&
        r.status === "closed" &&
        r.from <= details.to &&
        r.to >= details.from,
    )
  )
    throw new ApplicationFailure("conflict");
  const item: Reconciliation = {
    ...details,
    id: requestId,
    version: 0,
    status: "open",
    createdAt: context.now,
    closedAt: null,
    adjustmentEntryId: null,
    entryIds: [],
  };
  state.reconciliations.push(item);
  return item;
}

/**
 * Records the difference as an explicit adjustment with a justification and origin. It is never
 * created automatically, because that would hide missing data.
 */
export function adjustReconciliation(
  state: LedgerState,
  input: {
    id: string;
    version: number;
    justification: string;
    preview: NonNullable<ReturnType<typeof adjustmentPreview>>;
    currency: EntryDetails["currency"];
    tenantId: string;
  },
  context: Pick<CommandContext, "now" | "newId">,
) {
  const item = open(state, input.id, input.version);
  if (item.status !== "open") throw new ApplicationFailure("conflict");
  if (state.entries.length >= entryCapacity)
    throw new ApplicationFailure("capacity");
  const recordedAt = context.now;
  const details: EntryDetails = {
    kind: "adjustment",
    amount: input.preview.amount,
    currency: input.currency,
    accountId: item.accountId,
    destinationAccountId: null,
    date: input.preview.date,
    destinationDate: null,
    description: input.justification,
    payee: "",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
    direction: input.preview.direction,
  };
  const entry: Entry = {
    ...details,
    id: context.newId(),
    tenantId: input.tenantId,
    version: 1,
    origin: {
      type: "reconciliation",
      recordedAt,
      original: structuredClone(details),
      batchId: item.id,
    },
    history: [{ version: 1, recordedAt, details: structuredClone(details) }],
  };
  state.entries.push(entry);
  item.adjustmentEntryId = entry.id;
  return { reconciliation: item, entry: presentEntry(entry) };
}

/**
 * Closes with the movements the person saw. A concurrent edit that changed the period's
 * movements is a conflict; the conferred records become protected.
 */
export function closeReconciliation(
  state: LedgerState,
  input: { id: string; version: number; seenIds: readonly string[] },
  context: Pick<CommandContext, "now">,
) {
  const item = open(state, input.id, input.version);
  const seen = new Set(input.seenIds);
  const inPeriod = entriesInPeriod(state.entries, item);
  if (
    inPeriod.length !== seen.size ||
    inPeriod.some((entry) => !seen.has(entry.id))
  )
    throw new ApplicationFailure("conflict");
  for (const entry of inPeriod) entry.reconciliationId = item.id;
  item.status = "closed";
  item.closedAt = context.now;
  item.entryIds = inPeriod.map((entry) => entry.id);
  return item;
}

export function reopenReconciliation(
  state: LedgerState,
  input: { id: string; version: number },
) {
  const item = open(state, input.id, input.version);
  for (const entry of state.entries)
    if (entry.reconciliationId === input.id) entry.reconciliationId = null;
  item.status = "open";
  item.closedAt = null;
  item.entryIds = [];
  return item;
}

export function removeReconciliation(
  state: LedgerState,
  input: { id: string },
) {
  const item = state.reconciliations.find((r) => r.id === input.id);
  if (!item) throw new ApplicationFailure("notFound");
  if (item.status === "closed") throw new ApplicationFailure("conflict");
  state.reconciliations = state.reconciliations.filter(
    (r) => r.id !== input.id,
  );
  return { id: input.id };
}

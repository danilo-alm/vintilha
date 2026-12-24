import { AsyncLocalStorage } from "node:async_hooks";
import type { SyncChange } from "@/modules/sync/contracts/collections";

/** What the tenant transactions of one request committed to the change log. */
export interface CommittedChanges {
  cursor: number | null;
  changes: SyncChange[];
}
/** One for the whole process, for the reason given in `client-ids.ts`. */
const shared = globalThis as typeof globalThis & {
  __vintilhaCommittedChanges?: AsyncLocalStorage<CommittedChanges>;
};
const scope = (shared.__vintilhaCommittedChanges ??=
  new AsyncLocalStorage<CommittedChanges>());

/**
 * Runs a request and collects the changes its tenant transactions committed, in commit order.
 * Only committed transactions report; a rolled-back one leaves nothing behind.
 */
export async function captureCommits<T>(operation: () => Promise<T>) {
  const committed: CommittedChanges = { cursor: null, changes: [] };
  const result = await scope.run(committed, operation);
  return { result, committed };
}

export function reportCommit(changes: readonly SyncChange[], cursor: number) {
  const committed = scope.getStore();
  if (!committed) return;
  committed.changes.push(...changes);
  committed.cursor = Math.max(committed.cursor ?? 0, cursor);
}

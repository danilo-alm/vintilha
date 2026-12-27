import type { SyncCollection } from "@/modules/sync/contracts/collections";
import { collectionSpecs, internalSpecs } from "./collection-specs";

/**
 * Physical table of each logical sync collection, and the internal tables that never reach the
 * change log (idempotency records, API tokens, Open Finance). State-store tables come from the
 * collection specs; accounts and report files are written by their own adapters.
 */
export const syncTables: Readonly<Record<string, SyncCollection | null>> = {
  ...Object.fromEntries(
    Object.entries(collectionSpecs).map(([collection, spec]) => [
      spec.table,
      collection as SyncCollection,
    ]),
  ),
  accounts: "accounts.accounts",
  report_files: "reports.files",
  account_requests: null,
  open_finance_keys: null,
  ...Object.fromEntries(
    Object.values(internalSpecs).map((spec) => [spec.table, null]),
  ),
};

/** The logical collection of a table, `null` for internal ones; throws for an unlisted table. */
export function syncCollectionOf(table: string): SyncCollection | null {
  if (!Object.prototype.hasOwnProperty.call(syncTables, table))
    throw new Error("Table missing from the sync collection map");
  return syncTables[table]!;
}

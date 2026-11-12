import type { AccountCapability } from "@/modules/access/application/access";

/**
 * Logical, stable names of the collections that take part in entity sync (D-54). Clients only
 * ever see these names; the physical tables are mapped in the persistence adapter. Each
 * collection is readable with the capability of the module that owns it.
 */
export const syncCollections = {
  "accounts.accounts": { read: "accounts:read" },
  "accounts.financeConnections": { read: "accounts:read" },
  "balances.references": { read: "balances:read" },
  "ledger.entries": { read: "ledger:read" },
  "ledger.labels": { read: "ledger:read" },
  "ledger.rules": { read: "ledger:read" },
  "ledger.views": { read: "ledger:read" },
  "ledger.batches": { read: "ledger:read" },
  "ledger.rates": { read: "ledger:read" },
  "ledger.reviewDismissals": { read: "ledger:read" },
  "ledger.attachments": { read: "ledger:read" },
  "ledger.reconciliations": { read: "ledger:read" },
  "ledger.imports": { read: "ledger:read" },
  "cards.cards": { read: "cards:read" },
  "cards.charges": { read: "cards:read" },
  "cards.obligations": { read: "cards:read" },
  "planning.budgets": { read: "planning:read" },
  "planning.goals": { read: "planning:read" },
  "planning.recurrences": { read: "planning:read" },
  "planning.scenarios": { read: "planning:read" },
  "planning.dismissals": { read: "planning:read" },
  "planning.envelopes": { read: "planning:read" },
  "investments.assets": { read: "investments:read" },
  "investments.declarations": { read: "investments:read" },
  "investments.quotes": { read: "investments:read" },
  "investments.incomes": { read: "investments:read" },
  "investments.netWorthItems": { read: "investments:read" },
  "investments.operations": { read: "investments:read" },
  "investments.events": { read: "investments:read" },
  "sharing.expenses": { read: "sharing:read" },
  "sharing.obligations": { read: "sharing:read" },
  "notifications.notifications": { read: "notifications:read" },
  "notifications.preferences": { read: "notifications:read" },
  "reports.versions": { read: "reports:read" },
  "reports.schedules": { read: "reports:read" },
  "reports.closings": { read: "reports:read" },
  "reports.files": { read: "reports:read" },
} as const satisfies Record<string, { read: AccountCapability }>;

export type SyncCollection = keyof typeof syncCollections;
export type SyncOperation = "upsert" | "delete";

/** One entry of the change log: which entity changed, to which version, and how. */
export interface SyncChange {
  collection: SyncCollection;
  id: string;
  version: number;
  op: SyncOperation;
}

export function isSyncCollection(name: string): name is SyncCollection {
  return Object.prototype.hasOwnProperty.call(syncCollections, name);
}

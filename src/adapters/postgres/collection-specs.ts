import type { SyncCollection } from "@/modules/sync/contracts/collections";

/**
 * Physical shape of one collection. Readable fields live in `data` (jsonb) so SQL can filter them;
 * only the listed financial `secret` keys are sealed in the AES-GCM `secret` envelope, under the
 * tenant's data key (one DEK per tenant and version, resolved once per read/change transaction).
 */
export interface CollectionSpec {
  /** Table in the `vintilha` schema. Names are fixed constants, never user input. */
  table: string;
  /** AAD purpose; distinct per collection so ciphertext cannot be moved between them. */
  purpose: string;
  /** Top-level item keys that hold financial values. Empty: the table has no `secret` column. */
  secret?: readonly string[];
  /** Optional opaque parent reference that exists only for relational integrity. */
  parent?: { column: string; field: string };
  /** Skip on plain reads; loaded only inside `change` (idempotency records). */
  lazy?: boolean;
  /** Generated text date columns used to pre-filter reads without decrypting anything. */
  range?: readonly [string, string];
  /**
   * Removing an item from the collection writes a tombstone (`deletedAt` in `data`) instead of
   * failing. Tombstoned rows are never loaded again; runtime roles have no DELETE, so nothing is
   * physically erased and relational references stay valid.
   */
  softDelete?: boolean;
}

const byAsset = { column: "asset_id", field: "assetId" } as const;
const byCard = { column: "card_id", field: "cardId" } as const;

/**
 * The single definition of every state-store collection. Adapters build their stores from these
 * entries, and entity sync reads the same entries, so a collection is described once.
 */
export const collectionSpecs = {
  "balances.references": {
    table: "balance_references",
    purpose: "balance-reference",
    // The date is readable; the balance and the revisions (which repeat balances) are sealed.
    secret: ["amount", "history"],
  },
  "ledger.entries": {
    table: "ledger_entries",
    purpose: "ledger-entry",
    secret: [
      "amount",
      "history",
      "origin",
      "splitAmounts",
      "destinationAmount",
      "mergedEnd",
      "mergedFrom",
    ],
    parent: { column: "account_id", field: "accountId" },
    range: ["entry_date", "dest_date"],
    softDelete: true,
  },
  "ledger.labels": {
    table: "ledger_labels",
    purpose: "ledger-label",
    softDelete: true,
  },
  "ledger.rules": {
    table: "ledger_rules",
    purpose: "ledger-rule",
    softDelete: true,
  },
  "ledger.views": {
    table: "ledger_views",
    purpose: "ledger-view",
    secret: ["min", "max"],
    softDelete: true,
  },
  "ledger.batches": { table: "ledger_batches", purpose: "ledger-batch" },
  "ledger.rates": { table: "fx_rates", purpose: "fx-rate", softDelete: true },
  "ledger.reviewDismissals": {
    table: "review_dismissals",
    purpose: "review-dismissal",
  },
  "ledger.attachments": {
    table: "attachments",
    purpose: "attachment",
    softDelete: true,
  },
  "ledger.reconciliations": {
    table: "reconciliations",
    purpose: "reconciliation",
    secret: ["statementBalance"],
    softDelete: true,
  },
  "ledger.imports": {
    table: "import_batches",
    purpose: "import-batch",
    secret: ["rows", "counts"],
    lazy: true,
  },
  "cards.cards": { table: "cards", purpose: "card", secret: ["creditLimit"] },
  "cards.charges": {
    table: "card_charges",
    purpose: "card-charge",
    secret: ["amount"],
    parent: byCard,
    softDelete: true,
  },
  "cards.obligations": {
    table: "card_obligations",
    purpose: "card-obligation",
    secret: ["financedAmount", "installmentAmount"],
    parent: byCard,
    softDelete: true,
  },
  "planning.budgets": {
    table: "planning_budgets",
    purpose: "planning-budget",
    secret: ["limit"],
  },
  "planning.goals": {
    table: "planning_goals",
    purpose: "planning-goal",
    secret: ["target", "essentialMonthly", "contributions"],
  },
  "planning.recurrences": {
    table: "planning_recurrences",
    purpose: "planning-recurrence",
    secret: ["amount", "exceptions"],
  },
  "planning.scenarios": {
    table: "planning_scenarios",
    purpose: "planning-scenario",
    secret: ["adjustments"],
  },
  "planning.dismissals": {
    table: "planning_dismissals",
    purpose: "planning-dismissal",
    secret: ["signature"],
  },
  "planning.envelopes": {
    table: "planning_envelopes",
    purpose: "planning-envelope",
    secret: ["allocations"],
  },
  "investments.assets": { table: "invest_assets", purpose: "invest-asset" },
  "investments.declarations": {
    table: "invest_declarations",
    purpose: "invest-declaration",
    secret: ["quantity", "costTotal", "history"],
    parent: byAsset,
  },
  "investments.quotes": {
    table: "invest_quotes",
    purpose: "invest-quote",
    parent: byAsset,
  },
  "investments.incomes": {
    table: "invest_incomes",
    purpose: "invest-income",
    secret: ["unitValue", "total", "eligibleQuantity"],
    parent: byAsset,
  },
  "investments.netWorthItems": {
    table: "networth_items",
    purpose: "networth-item",
    secret: ["value", "principal", "history", "debt"],
  },
  "investments.operations": {
    table: "invest_operations",
    purpose: "invest-operation",
    secret: ["quantity", "unitPrice", "grossTotal", "costs"],
    parent: byAsset,
    softDelete: true,
  },
  "investments.events": {
    table: "invest_events",
    purpose: "invest-event",
    parent: byAsset,
    softDelete: true,
  },
  "sharing.expenses": {
    table: "shared_expenses",
    purpose: "shared-expense",
    secret: ["total", "shares", "settlementAmounts"],
    softDelete: true,
  },
  "sharing.obligations": {
    table: "personal_obligations",
    purpose: "personal-obligation",
    secret: ["amount", "settlementAmounts"],
    softDelete: true,
  },
  "notifications.notifications": {
    table: "notifications",
    purpose: "notification",
  },
  "notifications.preferences": {
    table: "notification_preferences",
    purpose: "notification-preferences",
  },
  "reports.versions": {
    table: "report_versions",
    purpose: "report-version",
    secret: ["document"],
  },
  "reports.schedules": {
    table: "report_schedules",
    purpose: "report-schedule",
  },
  "reports.closings": {
    table: "period_closings",
    purpose: "period-closing",
    secret: ["totals"],
  },
} as const satisfies Partial<Record<SyncCollection, CollectionSpec>>;

/** Collections stored in the state store that never take part in sync. */
export const internalSpecs = {
  ledgerRequests: {
    table: "ledger_requests",
    purpose: "ledger-request",
    secret: ["fingerprint"],
    parent: { column: "entry_id", field: "entryId" },
    lazy: true,
  },
  apiTokens: { table: "api_tokens", purpose: "api-token" },
  // Open Finance stays online-only and outside sync (sincronizacao-por-entidades.md).
  financeConnections: {
    table: "open_finance_connections",
    purpose: "open-finance-v1",
    secret: ["values"],
  },
} as const satisfies Record<string, CollectionSpec>;

export type StateCollection = keyof typeof collectionSpecs;

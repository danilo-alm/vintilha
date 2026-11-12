import type { SyncCollection } from "@/modules/sync/contracts/collections";

/**
 * Physical table of each logical sync collection, and the internal tables that never reach the
 * change log (idempotency records, API tokens). Every table a state store writes must be listed
 * here: an unlisted table is refused when the store is built, so no write escapes the log.
 */
export const syncTables = {
  accounts: "accounts.accounts",
  open_finance_connections: "accounts.financeConnections",
  balance_references: "balances.references",
  ledger_entries: "ledger.entries",
  ledger_labels: "ledger.labels",
  ledger_rules: "ledger.rules",
  ledger_views: "ledger.views",
  ledger_batches: "ledger.batches",
  fx_rates: "ledger.rates",
  review_dismissals: "ledger.reviewDismissals",
  attachments: "ledger.attachments",
  reconciliations: "ledger.reconciliations",
  import_batches: "ledger.imports",
  cards: "cards.cards",
  card_charges: "cards.charges",
  card_obligations: "cards.obligations",
  planning_budgets: "planning.budgets",
  planning_goals: "planning.goals",
  planning_recurrences: "planning.recurrences",
  planning_scenarios: "planning.scenarios",
  planning_dismissals: "planning.dismissals",
  planning_envelopes: "planning.envelopes",
  invest_assets: "investments.assets",
  invest_declarations: "investments.declarations",
  invest_quotes: "investments.quotes",
  invest_incomes: "investments.incomes",
  networth_items: "investments.netWorthItems",
  invest_operations: "investments.operations",
  invest_events: "investments.events",
  shared_expenses: "sharing.expenses",
  personal_obligations: "sharing.obligations",
  notifications: "notifications.notifications",
  notification_preferences: "notifications.preferences",
  report_versions: "reports.versions",
  report_schedules: "reports.schedules",
  period_closings: "reports.closings",
  report_files: "reports.files",
  // Internal: never synced.
  ledger_requests: null,
  account_requests: null,
  api_tokens: null,
} as const satisfies Record<string, SyncCollection | null>;

export type SyncTable = keyof typeof syncTables;

/** The logical collection of a table, `null` for internal ones; throws for an unlisted table. */
export function syncCollectionOf(table: string): SyncCollection | null {
  if (!Object.prototype.hasOwnProperty.call(syncTables, table))
    throw new Error("Table missing from the sync collection map");
  return syncTables[table as SyncTable];
}

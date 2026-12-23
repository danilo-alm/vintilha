import { Pool } from "pg";
import { databaseConfiguration } from "./runtime-config";
import { checkDevelopmentStorage } from "@/adapters/storage/development";
import { readDevelopmentKeyFile } from "@/adapters/crypto/local-key-provider";

/** Every table of the financial schema must be listed here and protected by forced RLS. */
export const protectedTables = [
  "account_requests",
  "accounts",
  "api_tokens",
  "attachments",
  "balance_references",
  "card_charges",
  "card_obligations",
  "cards",
  "data_keys",
  "email_contents",
  "fx_rates",
  "import_batches",
  "invest_assets",
  "invest_declarations",
  "invest_events",
  "invest_incomes",
  "invest_operations",
  "invest_quotes",
  "ledger_batches",
  "ledger_entries",
  "ledger_labels",
  "ledger_requests",
  "ledger_rules",
  "ledger_views",
  "networth_items",
  "notification_preferences",
  "notifications",
  "open_finance_connections",
  "period_closings",
  "planning_budgets",
  "planning_dismissals",
  "planning_envelopes",
  "planning_goals",
  "planning_recurrences",
  "planning_scenarios",
  "reconciliations",
  "report_schedules",
  "report_files",
  "report_versions",
  "review_dismissals",
  "shared_expenses",
  "sync_changes",
  "sync_cursors",
  "personal_obligations",
  "tenants",
];
export async function checkDevelopment(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === "production" || env.VINTILHA_LOCAL_BOOTSTRAP !== "true")
    throw new Error("Development checks disabled");
  const { connectionString } = databaseConfiguration("web", env);
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  try {
    const { rows } = await pool.query(
      "SELECT NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) AS safe FROM pg_roles r WHERE rolname=current_user",
    );
    if (rows[0]?.safe !== true) throw new Error();
    const tables = await pool.query(
      "SELECT c.relname, c.relrowsecurity AND c.relforcerowsecurity AND c.relowner <> (SELECT oid FROM pg_roles WHERE rolname=current_user) AS safe FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='vintilha' AND c.relkind='r'",
    );
    const found = tables.rows.map((row) => String(row.relname)).sort();
    if (
      JSON.stringify(found) !== JSON.stringify([...protectedTables].sort()) ||
      tables.rows.some((row) => row.safe !== true)
    )
      throw new Error();
    const privateRows = await pool.query("SELECT * FROM vintilha.accounts");
    if (privateRows.rowCount !== 0) throw new Error();
    const worker = await pool.query(
      "SELECT vintilha_jobs.healthy() AS healthy",
    );
    if (worker.rows[0]?.healthy !== true) throw new Error();
    await readDevelopmentKeyFile(env.LOCAL_KEK_PATH ?? "");
    await readDevelopmentKeyFile(env.AUTH_INDEX_KEY_PATH ?? "");
    await checkDevelopmentStorage(env);
    const base = env.DEVELOPMENT_WEB_ENDPOINT,
      origin = env.APP_URL;
    if (!base || !origin) throw new Error();
    const login = await fetch(new URL("/login", base), {
      signal: AbortSignal.timeout(10000),
    });
    if (login.status !== 200) throw new Error();
    const privateResponse = await fetch(new URL("/api/accounts", base), {
      signal: AbortSignal.timeout(10000),
    });
    if (privateResponse.status !== 401) throw new Error();
  } catch {
    throw new Error(
      "Development check failed; no configuration or private data was logged",
    );
  } finally {
    await pool.end();
  }
}

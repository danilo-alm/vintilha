import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { migrateProductionDatabase } from "../src/adapters/postgres/migrate";

try {
  // Fixed secret mount, containing only the URL. No environment or runtime fallback.
  const connectionString = await readFile(
    "/run/secrets/database_migrations_url",
    "utf8",
  );
  await migrateProductionDatabase(
    {
      NODE_ENV: process.env.NODE_ENV,
      DATABASE_MIGRATIONS_URL: connectionString,
    },
    resolve("migrations"),
  );
  console.log(
    "Production migrations applied. Private production data remains blocked.",
  );
} catch {
  console.error(
    "Production migrations failed; verify the dedicated DATABASE_MIGRATIONS_URL secret, production mode, migrator role and migration compatibility. No runtime fallback.",
  );
  process.exitCode = 1;
}

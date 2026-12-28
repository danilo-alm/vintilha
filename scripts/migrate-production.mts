import { resolve } from "node:path";
import { migrateProductionDatabase } from "../src/adapters/postgres/migrate";

try {
  // Only the migration credential: no fallback to the connection of the web or the worker.
  await migrateProductionDatabase(
    {
      NODE_ENV: process.env.NODE_ENV,
      DATABASE_MIGRATIONS_URL: process.env.DATABASE_MIGRATIONS_URL,
    },
    resolve("migrations"),
  );
  console.log("Production migrations applied.");
} catch {
  console.error(
    "Production migrations failed; verify DATABASE_MIGRATIONS_URL, production mode, migrator role and migration compatibility. No runtime fallback.",
  );
  process.exitCode = 1;
}

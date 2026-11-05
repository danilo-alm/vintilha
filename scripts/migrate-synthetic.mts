import { resolve } from "node:path";
import { migrateSyntheticDatabase } from "../src/adapters/postgres/migrate";

try {
  await migrateSyntheticDatabase(process.env, resolve("migrations"));
  console.log(
    "Synthetic migrations applied. Private production data remains blocked.",
  );
} catch {
  console.error(
    "Synthetic migrations unavailable: require dedicated DATABASE_MIGRATIONS_URL, non-production mode and VINTILHA_SYNTHETIC_DATABASE=true. No runtime fallback.",
  );
  process.exitCode = 1;
}

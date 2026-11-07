import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { installJobQueue } from "@/adapters/jobs/installation";
import {
  ConfigurationFailure,
  databaseConfiguration,
} from "@/bootstrap/runtime-config";

/** Explicit operational process only. Never imported by web/worker bootstrap. */
export async function migrateSyntheticDatabase(
  env: Readonly<Record<string, string | undefined>>,
  folder: string,
) {
  if (
    env.NODE_ENV === "production" ||
    env.VINTILHA_SYNTHETIC_DATABASE !== "true"
  )
    throw new ConfigurationFailure(["VINTILHA_SYNTHETIC_DATABASE", "NODE_ENV"]);
  await migrateDatabase(env, folder);
}

/** Explicit production schema operation; does not enable the private runtime. */
export async function migrateProductionDatabase(
  env: Readonly<Record<string, string | undefined>>,
  folder: string,
) {
  if (env.NODE_ENV !== "production")
    throw new ConfigurationFailure(["NODE_ENV"]);
  await migrateDatabase(env, folder);
}

async function migrateDatabase(
  env: Readonly<Record<string, string | undefined>>,
  folder: string,
) {
  const { connectionString } = databaseConfiguration("migrations", env);
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  try {
    const { rows } = await pool.query(
      "SELECT current_user = 'vintilha_migrator' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AS safe FROM pg_roles WHERE rolname = current_user",
    );
    if (rows[0]?.safe !== true) throw new Error();
    await migrate(drizzle(pool), {
      migrationsFolder: folder,
      migrationsSchema: "vintilha_migrations",
    });
    await installJobQueue(pool);
  } catch {
    throw new Error(
      "Database migration failed; verify operational configuration and migration compatibility",
    );
  } finally {
    await pool.end();
  }
}

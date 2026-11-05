import { Pool } from "pg";
import { z } from "zod";
import { databaseConfiguration } from "@/bootstrap/runtime-config";

/** One-shot local installation process. Its admin URL is never given to web/worker. */
export async function bootstrapDevelopmentDatabase(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === "production" || env.VINTILHA_LOCAL_BOOTSTRAP !== "true")
    throw new Error("Development bootstrap disabled");
  const { connectionString } = databaseConfiguration("maintenance", env);
  const config = z
    .object({
      DEVELOPMENT_DATABASE_NAME: z.string().regex(/^[a-z][a-z0-9_]{2,62}$/),
      DEVELOPMENT_WEB_PASSWORD: z.string().regex(/^[a-f0-9]{64}$/),
      DEVELOPMENT_MIGRATOR_PASSWORD: z.string().regex(/^[a-f0-9]{64}$/),
      DEVELOPMENT_WORKER_PASSWORD: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .parse(env);
  const roles = [
    { name: "vintilha_web", password: config.DEVELOPMENT_WEB_PASSWORD },
    {
      name: "vintilha_migrator",
      password: config.DEVELOPMENT_MIGRATOR_PASSWORD,
    },
    { name: "vintilha_worker", password: config.DEVELOPMENT_WORKER_PASSWORD },
  ];
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  const client = await pool.connect();
  try {
    const actual = await client.query(
      "SELECT current_database() AS database, rolsuper FROM pg_roles WHERE rolname=current_user",
    );
    if (
      actual.rows[0]?.database !== config.DEVELOPMENT_DATABASE_NAME ||
      actual.rows[0]?.rolsuper !== true
    )
      throw new Error();
    await client.query("BEGIN");
    for (const role of roles) {
      const existing = await client.query(
        "SELECT r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS unsafe FROM pg_roles r WHERE r.rolname=$1",
        [role.name],
      );
      if (existing.rows[0]?.unsafe === true) throw new Error();
      if (!existing.rows.length) {
        const ddl = await client.query(
          "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text,$2::text) AS ddl",
          [role.name, role.password],
        );
        await client.query(ddl.rows[0].ddl);
      }
    }
    const ddl = await client.query(
      "SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC; GRANT CONNECT ON DATABASE %I TO vintilha_web,vintilha_worker,vintilha_migrator; GRANT CREATE ON DATABASE %I TO vintilha_migrator; REVOKE CREATE ON DATABASE %I FROM vintilha_web,vintilha_worker', $1::text,$1::text,$1::text,$1::text) AS ddl",
      [config.DEVELOPMENT_DATABASE_NAME],
    );
    await client.query(ddl.rows[0].ddl);
    await client.query("REVOKE ALL ON SCHEMA public FROM PUBLIC");
    await client.query("COMMIT");
    for (const role of roles) {
      const url = new URL(connectionString);
      url.username = role.name;
      url.password = role.password;
      const restricted = new Pool({
        connectionString: url.toString(),
        max: 1,
        connectionTimeoutMillis: 5000,
      });
      try {
        await restricted.query("SELECT 1");
      } finally {
        await restricted.end();
      }
    }
  } catch {
    await client.query("ROLLBACK");
    throw new Error(
      "Development database bootstrap failed; existing credentials were not rotated",
    );
  } finally {
    client.release();
    await pool.end();
  }
}

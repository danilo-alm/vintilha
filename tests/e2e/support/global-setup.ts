import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool } from "pg";
import type { TestProject } from "vitest/node";
import { migrateSyntheticDatabase } from "@/adapters/postgres/migrate";
import { apiRoutes, concrete, pageRoutes } from "./routes";
import { startFakePolp } from "./fake-polp";
import { fakeBrapiToken, startFakeBrapi } from "./fake-brapi";

export interface E2EEnvironment {
  origin: string;
  migratorUrl: string;
  runtimeUrl: string;
  authSecret: string;
  keyPath: string;
  indexKeyHex: string;
  installationId: string;
  /** Loopback double of brapi; `GET /__calls` counts provider calls per endpoint and symbol. */
  brapiOrigin: string;
}
declare module "vitest" {
  export interface ProvidedContext {
    e2e: E2EEnvironment;
  }
}

/** Slower per page, with React's development warnings: for looking into one failure. */
const development = process.env.VINTILHA_E2E_DEV === "true";

async function freePort() {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const address = probe.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  await new Promise<void>((done, reject) =>
    probe.close((error) => (error ? reject(error) : done())),
  );
  return address.port;
}

async function createRoles(adminUrl: string) {
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const urls: Record<string, string> = {};
  try {
    for (const name of [
      "vintilha_migrator",
      "vintilha_web",
      "vintilha_worker",
    ]) {
      const password = randomBytes(32).toString("hex");
      const { rows } = await admin.query(
        "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) AS ddl",
        [name, password],
      );
      await admin.query(rows[0].ddl);
      const url = new URL(adminUrl);
      url.username = name;
      url.password = password;
      urls[name] = url.toString();
    }
    await admin.query(
      "REVOKE ALL ON DATABASE vintilha_synthetic FROM PUBLIC; GRANT CONNECT ON DATABASE vintilha_synthetic TO vintilha_migrator, vintilha_web, vintilha_worker; GRANT CREATE ON DATABASE vintilha_synthetic TO vintilha_migrator; REVOKE ALL ON SCHEMA public FROM PUBLIC",
    );
  } finally {
    await admin.end();
  }
  return urls;
}

async function waitUntilServing(
  origin: string,
  server: ChildProcess,
  logPath: string,
) {
  for (let attempt = 0; attempt < 600; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) break;
    try {
      if ((await fetch(`${origin}/login`)).ok) return;
    } catch {}
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`The e2e server did not start. See ${logPath}`);
}

/**
 * `next dev` compiles a route on its first request, which can outlast any reasonable wait inside a
 * test. Everything is compiled here first, so a slow build fails as a build problem and tests only
 * ever measure the application. Answers do not matter: a 401 or a redirect has loaded the route.
 * Requests go in batches because the compiler joins what is pending into one rebuild; one at a time
 * costs a full rebuild each.
 */
async function warm(origin: string) {
  const started = Date.now();
  // The last one loads the not-found page, which tests of removed routes depend on.
  const routes = [...pageRoutes(), ...apiRoutes(), "/warm-up-not-found"];
  const batch = 24;
  for (let index = 0; index < routes.length; index += batch)
    await Promise.all(
      routes.slice(index, index + batch).map(async (route) => {
        try {
          await fetch(`${origin}${concrete(route)}`, {
            redirect: "manual",
            signal: AbortSignal.timeout(300_000),
          });
        } catch (error) {
          throw new Error(`Could not compile ${route} while warming`, {
            cause: error,
          });
        }
      }),
    );
  console.info(
    `e2e: ${routes.length} routes compiled in ${Math.round((Date.now() - started) / 1000)}s`,
  );
}

export default async function setup(project: TestProject) {
  const adminUrl = process.env.VINTILHA_TEST_DATABASE_URL;
  if (
    !adminUrl ||
    new URL(adminUrl).hostname !== "127.0.0.1" ||
    new URL(adminUrl).pathname !== "/vintilha_synthetic"
  )
    throw new Error(
      "Use npm run test:e2e with its isolated synthetic database",
    );

  const urls = await createRoles(adminUrl);
  await migrateSyntheticDatabase(
    {
      DATABASE_MIGRATIONS_URL: urls.vintilha_migrator,
      VINTILHA_SYNTHETIC_DATABASE: "true",
      NODE_ENV: "test",
    },
    resolve("migrations"),
  );
  const directory = await mkdtemp(join(tmpdir(), "vintilha-e2e-keys-"));
  const keyPath = join(directory, "key");
  await writeFile(keyPath, randomBytes(32), { mode: 0o600 });
  const indexKey = randomBytes(32);
  const indexPath = join(directory, "identity-index");
  await writeFile(indexPath, indexKey, { mode: 0o600 });

  const brapi = await startFakeBrapi();
  const polp = await startFakePolp();
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const authSecret = randomBytes(32).toString("hex");
  const installationId = randomUUID();
  mkdirSync(resolve("test-results/e2e"), { recursive: true });
  // Per run: two runs on one machine must not write over each other's evidence.
  const logPath = `test-results/e2e/server-${port}.log`;
  const log = openSync(resolve(logPath), "w");
  const safeEnv = Object.fromEntries(
    [
      "PATH",
      "HOME",
      "TMPDIR",
      "CI",
      "PLAYWRIGHT_CHANNEL",
      "OBJECT_STORAGE_ENDPOINT",
      "OBJECT_STORAGE_REGION",
      "OBJECT_STORAGE_BUCKET",
      "OBJECT_STORAGE_ACCESS_KEY_ID",
      "OBJECT_STORAGE_SECRET_ACCESS_KEY",
      "OBJECT_STORAGE_FORCE_PATH_STYLE",
    ]
      .filter((name) => process.env[name] !== undefined)
      .map((name) => [name, process.env[name]]),
  );
  const workerLog = openSync(
    resolve(`test-results/e2e/worker-${port}.log`),
    "w",
  );
  const worker = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/worker.mts"],
    {
      env: {
        ...safeEnv,
        NODE_ENV: "test",
        DATABASE_WORKER_URL: urls.vintilha_worker,
        VINTILHA_APP_ENABLED: "true",
        ENCRYPTION_KEY_PROVIDER: "local",
        LOCAL_KEK_PATH: keyPath,
        WORKER_DISPATCH_INTERVAL_MS: "1000",
        MARKET_CATALOG_SYNC_ENABLED: "true",
        MARKET_CATALOG_BASE_URL: brapi.origin,
        PLAYWRIGHT_CHANNEL: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
      },
      stdio: ["ignore", workerLog, workerLog],
    },
  );
  const server = spawn(process.execPath, ["scripts/e2e-server.mjs"], {
    env: {
      ...safeEnv,
      NODE_ENV: "test",
      // That flag is for the public landing's own server: this one needs the private runtime.
      VINTILHA_E2E_PRODUCTION: undefined,
      // A production build with made-up data is what homologation is.
      ...(development
        ? {}
        : {
            VINTILHA_E2E_COMPILED: "true",
            VINTILHA_HOMOLOGATION: "true",
            VINTILHA_SYNTHETIC_DATABASE: "true",
            REQUEST_LIMITS: "off",
          }),
      PLAYWRIGHT_PORT: String(port),
      VINTILHA_APP_ENABLED: "true",
      APP_URL: origin,
      DATABASE_URL: urls.vintilha_web,
      AUTH_SECRET: authSecret,
      ENCRYPTION_KEY_PROVIDER: "local",
      LOCAL_KEK_PATH: keyPath,
      AUTH_INDEX_KEY_PATH: indexPath,
      INSTALLATION_ID: installationId,
      OPEN_FINANCE_PROVIDER: "polp",
      POLP_MODE: "sandbox",
      POLP_SANDBOX_CLIENT_ID: "synthetic-polp-client",
      POLP_SANDBOX_CLIENT_SECRET: "synthetic-polp-secret",
      VINTILHA_TEST_POLP_ORIGIN: polp.origin,
      MARKET_DATA_PROVIDER: "brapi",
      BRAPI_API_TOKEN: fakeBrapiToken,
      BRAPI_API_BASE_URL: brapi.origin,
      ...(process.env.VINTILHA_TEST_REDIS_URL
        ? { REDIS_URL: process.env.VINTILHA_TEST_REDIS_URL }
        : {}),
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: resolve(
        "tests/e2e/support/google-fonts-mock.cjs",
      ),
    },
    stdio: ["ignore", log, log],
  });
  // An interrupted run skips the teardown below: the server must not outlive it.
  const stopServer = () => {
    server.kill("SIGTERM");
    worker.kill("SIGTERM");
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    process.once(signal, stopServer);
  process.once("exit", stopServer);
  const teardown = async () => {
    process.removeListener("exit", stopServer);
    if (worker.exitCode === null && worker.signalCode === null) {
      const done = new Promise((resolve) => worker.once("exit", resolve));
      worker.kill("SIGTERM");
      await done;
    }
    closeSync(workerLog);
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = new Promise((done) => server.once("exit", done));
      server.kill("SIGTERM");
      await stopped;
    }
    closeSync(log);
    await brapi.close();
    await polp.close();
    await rm(directory, { recursive: true, force: true });
  };
  try {
    await waitUntilServing(origin, server, logPath);
    if (development) await warm(origin);
  } catch (error) {
    await teardown();
    throw error;
  }
  project.provide("e2e", {
    origin,
    migratorUrl: urls.vintilha_migrator!,
    runtimeUrl: urls.vintilha_web!,
    authSecret,
    keyPath,
    indexKeyHex: indexKey.toString("hex"),
    installationId,
    brapiOrigin: brapi.origin,
  });
  return teardown;
}

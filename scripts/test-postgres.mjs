import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

// Creates only a disposable, loopback-bound, synthetic database. No mounted volume
// or .env. Never discovers or connects to an operator's existing databases.
const suites = {
  integration: "vitest.integration.config.mts",
  e2e: "vitest.e2e.config.mts",
};
const suiteArgument = process.argv.find((arg) => arg.startsWith("--suite="));
const suiteConfig =
  suites[suiteArgument?.slice("--suite=".length) ?? "integration"];
if (!suiteConfig) throw new Error("Unknown test suite");
const forwarded = process.argv.slice(2).filter((arg) => arg !== suiteArgument);
const password = randomBytes(32).toString("hex");
const image =
  "postgres:18.3-trixie@sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db";
function docker(args, env = process.env) {
  const result = spawnSync("docker", args, { encoding: "utf8", env });
  if (result.status !== 0)
    throw new Error("Temporary PostgreSQL operation failed");
  return result.stdout.trim();
}
let container;
try {
  container = docker(
    [
      "run",
      "--rm",
      "--detach",
      "--tmpfs",
      "/var/lib/postgresql",
      "--publish",
      "127.0.0.1::5432",
      "--env",
      "POSTGRES_PASSWORD",
      "--env",
      "POSTGRES_DB=vintilha_synthetic",
      image,
    ],
    { ...process.env, POSTGRES_PASSWORD: password },
  );
  const port = docker(["port", container, "5432/tcp"]).split(":").at(-1);
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const probe = spawnSync(
      "docker",
      [
        "exec",
        container,
        "pg_isready",
        "-U",
        "postgres",
        "-d",
        "vintilha_synthetic",
      ],
      { stdio: "ignore" },
    );
    if (probe.status === 0) {
      ready = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready || !/^\d+$/u.test(port ?? ""))
    throw new Error("Temporary PostgreSQL not ready");
  const testEnv = Object.fromEntries(
    [
      "PATH",
      "HOME",
      "TMPDIR",
      "CI",
      "PLAYWRIGHT_CHANNEL",
      "VINTILHA_E2E_PRODUCTION",
    ]
      .filter((name) => process.env[name])
      .map((name) => [name, process.env[name]]),
  );
  const child = spawn(
    process.execPath,
    [
      "node_modules/vitest/vitest.mjs",
      "run",
      "--config",
      suiteConfig,
      ...forwarded,
    ],
    {
      stdio: "inherit",
      env: {
        ...testEnv,
        NODE_ENV: "test",
        VINTILHA_TEST_DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:${port}/vintilha_synthetic`,
      },
    },
  );
  const stop = () => child.kill("SIGTERM");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  process.exitCode = await new Promise((resolve) => {
    child.once("exit", (code) => resolve(code ?? 1));
    child.once("error", () => resolve(1));
  });
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
} catch {
  console.error(
    "Synthetic PostgreSQL test failed. Check local Docker availability; no external database was used.",
  );
  process.exitCode = 1;
} finally {
  if (container) {
    const result = spawnSync("docker", ["rm", "--force", container], {
      stdio: "ignore",
    });
    if (result.status !== 0) {
      console.error("Could not remove the temporary PostgreSQL container");
      process.exitCode = 1;
    }
  }
}

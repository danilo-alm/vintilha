import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { S3Client, CreateBucketCommand } from "@aws-sdk/client-s3";

// Creates only a disposable, loopback-bound, synthetic database. No mounted volume
// or .env. Never discovers or connects to an operator's existing databases.
const suites = {
  integration: "vitest.integration.config.mts",
  e2e: "vitest.e2e.config.mts",
  screens: "vitest.screens.config.mts",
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
const redisImage =
  "redis:8.8.0-alpine@sha256:9d317178eceac8454a2284a9e6df2466b93c745529947f0cd42a0fa9609d7005";
let container;
let storageContainer;
let cacheContainer;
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
  const storageId = randomBytes(16).toString("hex"),
    storageSecret = randomBytes(32).toString("hex");
  storageContainer = docker(
    [
      "run",
      "--rm",
      "--detach",
      "--tmpfs",
      "/data:uid=10001,gid=10001,mode=0700",
      "--tmpfs",
      "/var/log/rustfs:uid=10001,gid=10001,mode=0700",
      "--publish",
      "127.0.0.1::9000",
      "--env",
      "RUSTFS_ACCESS_KEY",
      "--env",
      "RUSTFS_SECRET_KEY",
      "--env",
      "RUSTFS_OBS_LOGGER_LEVEL=error",
      "rustfs/rustfs:1.0.4@sha256:ed9210d6411d77ffceb70d94b964a3cb7d225983368bc25bebe01e995293dcc2",
    ],
    {
      ...process.env,
      RUSTFS_ACCESS_KEY: storageId,
      RUSTFS_SECRET_KEY: storageSecret,
    },
  );
  const storagePort = docker(["port", storageContainer, "9000/tcp"])
    .split(":")
    .at(-1);
  const storageEndpoint = `http://127.0.0.1:${storagePort}`;
  let storageReady = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if (
        (
          await fetch(`${storageEndpoint}/health`, {
            signal: AbortSignal.timeout(1000),
          })
        ).ok
      ) {
        storageReady = true;
        break;
      }
    } catch {}
    await new Promise((done) => setTimeout(done, 500));
  }
  if (!storageReady) throw new Error("Temporary storage not ready");
  // Market-data first layer: public data only, loopback-bound, nothing persisted.
  cacheContainer = docker([
    "run",
    "--rm",
    "--detach",
    "--user",
    "999:1000",
    "--read-only",
    "--tmpfs",
    "/data:uid=999,gid=1000,mode=0700,size=16m",
    "--publish",
    "127.0.0.1::6379",
    redisImage,
    "redis-server",
    "--save",
    "",
    "--appendonly",
    "no",
    "--protected-mode",
    "no",
  ]);
  const cachePort = docker(["port", cacheContainer, "6379/tcp"])
    .split(":")
    .at(-1);
  let cacheReady = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const probe = spawnSync(
      "docker",
      ["exec", cacheContainer, "redis-cli", "ping"],
      { encoding: "utf8" },
    );
    if (probe.status === 0 && probe.stdout.trim() === "PONG") {
      cacheReady = true;
      break;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  if (!cacheReady || !/^\d+$/u.test(cachePort ?? ""))
    throw new Error("Temporary Redis not ready");
  const client = new S3Client({
    endpoint: storageEndpoint,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: storageId, secretAccessKey: storageSecret },
  });
  try {
    await client.send(
      new CreateBucketCommand({ Bucket: "vintilha-synthetic" }),
    );
  } finally {
    client.destroy();
  }
  const testEnv = Object.fromEntries(
    [
      "PATH",
      "HOME",
      "TMPDIR",
      "CI",
      "PLAYWRIGHT_CHANNEL",
      "VINTILHA_E2E_PRODUCTION",
      "VINTILHA_E2E_WORKERS",
      "VINTILHA_E2E_DEV",
      "VINTILHA_SCREENS_DIR",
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
        OBJECT_STORAGE_ENDPOINT: storageEndpoint,
        OBJECT_STORAGE_REGION: "us-east-1",
        OBJECT_STORAGE_BUCKET: "vintilha-synthetic",
        OBJECT_STORAGE_ACCESS_KEY_ID: storageId,
        OBJECT_STORAGE_SECRET_ACCESS_KEY: storageSecret,
        OBJECT_STORAGE_FORCE_PATH_STYLE: "true",
        VINTILHA_TEST_REDIS_URL: `redis://127.0.0.1:${cachePort}/0`,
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
  if (storageContainer)
    spawnSync("docker", ["rm", "--force", storageContainer], {
      stdio: "ignore",
    });
  if (cacheContainer)
    spawnSync("docker", ["rm", "--force", cacheContainer], {
      stdio: "ignore",
    });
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

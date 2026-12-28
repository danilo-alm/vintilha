import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  accessSync,
  closeSync,
  constants,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseEnv } from "node:util";

// Host launcher: Node built-ins only. One private file configures the installation, outside the
// checkout; compose.production.yaml hands each service only the variables it needs.
const file = resolve(
  process.env.VINTILHA_ENV_FILE?.trim() ||
    join(homedir(), ".config/vintilha/vintilha.env"),
);
const directory = dirname(file);
const keys = ["kek.bin", "identity-index.bin"].map((name) =>
  join(directory, "keys", name),
);
// The account questions need this terminal inside the container; a pipe must not get one.
const terminal = process.stdin.isTTY ? [] : ["-T"];
const actions = {
  up: ["up", "--detach", "--wait"],
  down: ["down"],
  status: ["ps", "--all"],
  logs: ["logs", "--follow", "--tail", "100"],
  provision: ["run", "--rm", "--no-deps", ...terminal, "provision-user"],
  "provision-admin": [
    "run",
    "--rm",
    "--no-deps",
    ...terminal,
    "provision-admin",
  ],
  // Followed by what the image runs: one backup now, unless told otherwise.
  backup: ["run", "--rm", "--no-deps", "-T", "backup"],
};
const required = [
  "APP_URL",
  "AUTH_SECRET",
  "INSTALLATION_ID",
  "DATABASE_URL",
  "DATABASE_WORKER_URL",
  "DATABASE_MIGRATIONS_URL",
  "OBJECT_STORAGE_ENDPOINT",
  "OBJECT_STORAGE_REGION",
  "OBJECT_STORAGE_BUCKET",
  "OBJECT_STORAGE_ACCESS_KEY_ID",
  "OBJECT_STORAGE_SECRET_ACCESS_KEY",
];
// The Compose file points these at its own Garage; only an external storage has to name them.
const bundledDefaults = ["OBJECT_STORAGE_ENDPOINT", "OBJECT_STORAGE_REGION"];
const backupRequired = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "BACKUP_AGE_RECIPIENT",
];
class Refusal extends Error {}

/** Both keys or none: replacing a lost key would make every stored value unreadable. */
function createKeys() {
  const existing = keys.filter((path) => existsSync(path));
  if (existing.length === keys.length) {
    console.log("Keys already exist and were not changed.");
    return;
  }
  if (existing.length)
    throw new Refusal(
      `Only one key exists in ${dirname(keys[0])}; restore the other from the backup. Nothing was created.`,
    );
  mkdirSync(dirname(keys[0]), { recursive: true, mode: 0o700 });
  for (const path of keys)
    writeFileSync(path, randomBytes(32), { mode: 0o600, flag: "wx" });
  console.log(
    `Keys created in ${dirname(keys[0])}. Keep a copy off this server: without them the data cannot be read.`,
  );
}

/** Takes a role's password out of its URL: the file holds each secret once. */
function rolePassword(values, name) {
  let password;
  try {
    password = new URL(values[name]).password;
  } catch {}
  if (!/^[a-f0-9]{64}$/u.test(password ?? ""))
    throw new Refusal(
      `With COMPOSE_PROFILES=bundled, ${name} needs a password from: openssl rand -hex 32`,
    );
  return password;
}

function configuration() {
  let values;
  try {
    accessSync(file, constants.R_OK);
    values = parseEnv(readFileSync(file, "utf8"));
  } catch {
    throw new Refusal(
      `Cannot read ${file}; copy .env.example to it and fill it in.`,
    );
  }
  const profiles = (values.COMPOSE_PROFILES ?? "").split(",");
  const bundled = profiles.includes("bundled");
  // Names only: a value never reaches the terminal.
  const missing = required.filter((name) =>
    values[name]?.trim()
      ? /[<>]/u.test(values[name])
      : !(bundled && bundledDefaults.includes(name)),
  );
  if (values.ENCRYPTION_KEY_PROVIDER === "gcp-kms" && !values.GCP_KMS_KEY_NAME)
    missing.push("GCP_KMS_KEY_NAME");
  if (bundled && !values.POSTGRES_PASSWORD) missing.push("POSTGRES_PASSWORD");
  // Garage also takes it as its RPC secret, which has a fixed format.
  if (
    bundled &&
    values.OBJECT_STORAGE_SECRET_ACCESS_KEY &&
    !/^[a-f0-9]{64}$/u.test(values.OBJECT_STORAGE_SECRET_ACCESS_KEY)
  )
    throw new Refusal(
      "With COMPOSE_PROFILES=bundled, OBJECT_STORAGE_SECRET_ACCESS_KEY must come from: openssl rand -hex 32",
    );
  if (profiles.includes("backup")) {
    if (!bundled)
      throw new Refusal(
        "The backup profile copies the bundled database; use COMPOSE_PROFILES=bundled,backup.",
      );
    missing.push(...backupRequired.filter((name) => !values[name]?.trim()));
  }
  if (missing.length)
    throw new Refusal(`Fill in ${file}: ${missing.join(", ")}`);
  if (statSync(file).mode & 0o077)
    console.warn(`Other users can read ${file}; run: chmod 600 ${file}`);
  return { bundled, backup: profiles.includes("backup"), values };
}

/** Output of a quiet step can carry credentials, so it is never shown. */
function compose(args, { quiet = false, env = {}, stdout } = {}) {
  const result = spawnSync(
    "docker",
    [
      "compose",
      "--env-file",
      file,
      "--project-name",
      "vintilha",
      "--file",
      "compose.production.yaml",
      ...args,
    ],
    {
      stdio: quiet
        ? ["ignore", "pipe", "pipe"]
        : ["inherit", stdout ?? "inherit", "inherit"],
      encoding: "utf8",
      env: { ...process.env, VINTILHA_CONFIG_DIR: directory, ...env },
    },
  );
  return !result.error && result.status === 0;
}

function pull({ values }, env) {
  // The tools images too: migrating and creating accounts must not depend on the registry later.
  const profiles = [values.COMPOSE_PROFILES, "migrations", "tools"]
    .filter(Boolean)
    .join(",");
  if (
    !compose(["pull", "--quiet"], {
      env: { ...env, COMPOSE_PROFILES: profiles },
    })
  )
    throw new Refusal("Production pull failed; see the output above.");
}

function migrate({ bundled, values }, env) {
  const run = (service, extra) =>
    compose(["run", "--rm", "--no-deps", "-T", service], {
      quiet: true,
      env: { ...env, ...extra },
    });
  if (bundled) {
    const passwords = {
      BUNDLED_WEB_PASSWORD: rolePassword(values, "DATABASE_URL"),
      BUNDLED_WORKER_PASSWORD: rolePassword(values, "DATABASE_WORKER_URL"),
      BUNDLED_MIGRATOR_PASSWORD: rolePassword(
        values,
        "DATABASE_MIGRATIONS_URL",
      ),
    };
    if (
      !compose(["up", "--detach", "--wait", "postgres", "garage", "redis"], {
        env,
      })
    )
      throw new Refusal(
        "PostgreSQL, storage or cache did not start; see the output above. Services were not updated.",
      );
    if (!run("database-bootstrap", passwords))
      throw new Refusal(
        "Database preparation failed; verify POSTGRES_PASSWORD and that the role passwords did not change after the first start. Services were not updated.",
      );
    if (!run("storage-bootstrap"))
      throw new Refusal(
        "Storage preparation failed; verify the OBJECT_STORAGE_* variables. Services were not updated.",
      );
  }
  if (!run("migrate"))
    throw new Refusal(
      "Production migrations failed; verify DATABASE_MIGRATIONS_URL, Docker/GHCR access, migrator permissions and migration compatibility. Services were not updated.",
    );
  console.log("Production migrations applied.");
}

/** A dump of the bundled database before its schema changes; the last five are kept. */
function dump(version, env) {
  const folder = join(directory, "backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/gu, "-");
  const target = join(folder, `${stamp}-before-${version}.dump`);
  const output = openSync(`${target}.partial`, "wx", 0o600);
  const done = compose(
    // prettier-ignore
    ["exec", "-T", "postgres", "pg_dump", "-U", "postgres", "-Fc", "vintilha"],
    { stdout: output, env },
  );
  closeSync(output);
  if (!done) {
    rmSync(`${target}.partial`);
    throw new Refusal("Database dump failed; services were not updated.");
  }
  renameSync(`${target}.partial`, target);
  const dumps = readdirSync(folder).filter((name) => name.endsWith(".dump"));
  for (const old of dumps.sort().slice(0, -5)) rmSync(join(folder, old));
}

/** Pins the version in the file only after its migrations, so a manual "up" never goes back. */
function pin(version) {
  const line = `VINTILHA_IMAGE_TAG=${version}`;
  const text = readFileSync(file, "utf8");
  const next = /^VINTILHA_IMAGE_TAG=.*$/mu.test(text)
    ? text.replace(/^VINTILHA_IMAGE_TAG=.*$/mu, line)
    : `${text.replace(/\n?$/u, "\n")}${line}\n`;
  writeFileSync(`${file}.next`, next, { mode: 0o600 });
  renameSync(`${file}.next`, file);
}

function deploy(config, version) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(version ?? ""))
    throw new Refusal("Use deploy <version>, for example 0.1.0-beta.");
  const env = { VINTILHA_IMAGE_TAG: version };
  pull(config, env);
  if (config.bundled) {
    if (!compose(["up", "--detach", "--wait", "postgres"], { env }))
      throw new Refusal("PostgreSQL did not start; see the output above.");
    dump(version, env);
  }
  migrate(config, env);
  pin(version);
  if (
    !compose(["up", "--detach", "--wait", "--remove-orphans"], { env }) ||
    // The proxy keeps running when only its file changed.
    !compose(
      // prettier-ignore
      ["exec", "-T", "caddy", "caddy", "reload", "--config", "/etc/caddy/Caddyfile"],
      { env },
    )
  )
    throw new Refusal("Production deploy failed; see the output above.");
  console.log(`Version ${version} is running.`);
}

try {
  const action = process.argv[2] ?? "up";
  if (action === "keys") createKeys();
  else {
    const steps = { deploy, migrate, pull };
    if (!(action in actions) && !(action in steps))
      throw new Refusal(
        `Use keys, ${[...Object.keys(steps), ...Object.keys(actions)].join(", ")}.`,
      );
    const config = configuration();
    // Compose would create a directory in place of a missing key file.
    if (keys.some((path) => !existsSync(path)))
      throw new Refusal(
        `Keys not found in ${dirname(keys[0])}; run node scripts/production.mjs keys, or restore them from the backup.`,
      );
    const extra = action === "backup" ? process.argv.slice(3) : [];
    if (action === "backup") {
      if (!config.backup)
        throw new Refusal(
          `Backup is off; add the backup profile to COMPOSE_PROFILES in ${file}.`,
        );
      if (!extra.length) extra.push("run");
    }
    if (action in steps) steps[action](config, process.argv[3]);
    else if (!compose([...actions[action], ...extra]))
      throw new Refusal(
        `Production ${action} failed; see the output above and check Docker.`,
      );
  }
} catch (error) {
  console.error(
    error instanceof Refusal
      ? error.message
      : "Production command failed; verify the configuration directory.",
  );
  process.exitCode = 1;
}

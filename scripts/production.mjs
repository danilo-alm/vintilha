import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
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
const actions = {
  migrate: ["run", "--rm", "--no-deps", "-T", "migrate"],
  pull: ["pull"],
  up: ["up", "--detach", "--wait"],
  down: ["down"],
  status: ["ps", "--all"],
  logs: ["logs", "--follow", "--tail", "100"],
  provision: ["run", "--rm", "--no-deps", "-T", "provision-user"],
  "provision-admin": ["run", "--rm", "--no-deps", "-T", "provision-admin"],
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
  // Names only: a value never reaches the terminal.
  const missing = required.filter(
    (name) => !values[name]?.trim() || /[<>]/u.test(values[name]),
  );
  if (values.ENCRYPTION_KEY_PROVIDER === "gcp-kms" && !values.GCP_KMS_KEY_NAME)
    missing.push("GCP_KMS_KEY_NAME");
  if (missing.length)
    throw new Refusal(`Fill in ${file}: ${missing.join(", ")}`);
  if (statSync(file).mode & 0o077)
    console.warn(`Other users can read ${file}; run: chmod 600 ${file}`);
}

try {
  const action = process.argv[2] ?? "up";
  if (action === "keys") createKeys();
  else {
    if (!(action in actions))
      throw new Refusal(`Use keys, ${Object.keys(actions).join(", ")}.`);
    configuration();
    // Compose would create a directory in place of a missing key file.
    if (keys.some((path) => !existsSync(path)))
      throw new Refusal(
        `Keys not found in ${dirname(keys[0])}; run npm run prod:keys, or restore them from the backup.`,
      );
    const migrating = action === "migrate";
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
        ...(migrating ? ["--profile", "migrations"] : []),
        ...actions[action],
      ],
      {
        // Migration failures can carry credentials, so that output is never shown.
        stdio: migrating ? ["ignore", "pipe", "pipe"] : "inherit",
        encoding: "utf8",
        env: { ...process.env, VINTILHA_CONFIG_DIR: directory },
      },
    );
    if (result.error || result.status !== 0)
      throw new Refusal(
        migrating
          ? "Production migrations failed; verify DATABASE_MIGRATIONS_URL, Docker/GHCR access, migrator permissions and migration compatibility. Services were not updated."
          : `Production ${action} failed; see the output above and check Docker.`,
      );
    if (migrating) console.log("Production migrations applied.");
  }
} catch (error) {
  console.error(
    error instanceof Refusal
      ? error.message
      : "Production command failed; verify the configuration directory.",
  );
  process.exitCode = 1;
}

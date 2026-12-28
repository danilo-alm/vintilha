import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const compose = readFileSync(join(root, "compose.production.yaml"), "utf8");
const service = (name: string) =>
  compose.match(
    new RegExp(`^ {2}${name}:\\n(?:(?: {3,}.*| *)\\n)+`, "mu"),
  )?.[0] ?? "";
const settings = {
  APP_URL: "https://synthetic.example.invalid",
  AUTH_SECRET: "synthetic-secret-auth",
  INSTALLATION_ID: "00000000-0000-4000-8000-000000000001",
  DATABASE_URL: "postgres://web:synthetic-secret@example.invalid/db",
  DATABASE_WORKER_URL: "postgres://worker:synthetic-secret@example.invalid/db",
  DATABASE_MIGRATIONS_URL:
    "postgres://migrator:synthetic-secret@example.invalid/db",
  OBJECT_STORAGE_ENDPOINT: "https://storage.example.invalid",
  OBJECT_STORAGE_REGION: "synthetic",
  OBJECT_STORAGE_BUCKET: "synthetic",
  OBJECT_STORAGE_ACCESS_KEY_ID: "synthetic",
  OBJECT_STORAGE_SECRET_ACCESS_KEY: "synthetic-secret",
};

let home: string, file: string, capture: string;
const run = (
  action: string,
  env: Record<string, string> = {},
  ...rest: string[]
) => {
  const result = spawnSync(
    process.execPath,
    [join(root, "scripts/production.mjs"), action, ...rest],
    {
      env: { PATH: home, HOME: home, NODE_ENV: "test", ...env },
      encoding: "utf8",
    },
  );
  return { status: result.status, output: result.stdout + result.stderr };
};
const configure = (path = file, values: Record<string, string> = settings) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    Object.entries(values)
      .map(([name, value]) => `${name}=${value}`)
      .join("\n"),
    { mode: 0o600 },
  );
};
const docker = (status = 0) =>
  writeFileSync(
    join(home, "docker"),
    `#!${process.execPath}
require("node:fs").writeFileSync(${JSON.stringify(capture)}, JSON.stringify({ args: process.argv.slice(2), directory: process.env.VINTILHA_CONFIG_DIR }));
console.error("postgres://synthetic-secret@example.invalid/db");
process.exit(${status});
`,
    { mode: 0o700 },
  );

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "vintilha-production-"));
  file = join(home, ".config/vintilha/vintilha.env");
  capture = join(home, "call.json");
  docker();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("production store healthchecks", () => {
  it("checks often only while starting, so an idle server stays idle", () => {
    const checks = compose
      .split("    healthcheck:\n")
      .slice(1)
      .filter((block) =>
        /pg_isready|\/garage|redis-cli/u.test(block.split("\n")[0]!),
      );
    expect(checks).toHaveLength(3);
    for (const check of checks) {
      expect(check).toMatch(/^ {6}test: .*\n {6}interval: 30s\n/u);
      expect(check.split("\n").slice(1, 6)).toContain(
        "      start_interval: 1s",
      );
    }
  });
});

describe("production host command", () => {
  it("reads ~/.config/vintilha/vintilha.env by default", () => {
    configure();
    expect(run("keys").status).toBe(0);
    expect(run("up").status).toBe(0);
    expect(JSON.parse(readFileSync(capture, "utf8"))).toEqual({
      args: [
        "compose",
        "--env-file",
        file,
        "--project-name",
        "vintilha",
        "--file",
        "compose.production.yaml",
        "up",
        "--detach",
        "--wait",
      ],
      directory: dirname(file),
    });
  });
  it("accepts another file through VINTILHA_ENV_FILE", () => {
    const other = join(home, "other/settings.env");
    configure(other);
    const env = { VINTILHA_ENV_FILE: other };
    run("keys", env);
    expect(run("status", env).status).toBe(0);
    expect(JSON.parse(readFileSync(capture, "utf8")).args).toContain(other);
  });
  it.each([0, 1])("hides the migration's output (exit %s)", (status) => {
    configure();
    run("keys");
    docker(status);
    const result = run("migrate");
    expect(result.status).toBe(status);
    expect(result.output).not.toContain("synthetic-secret");
    expect(result.output).toContain(
      status ? "Services were not updated" : "Production migrations applied.",
    );
    expect(JSON.parse(readFileSync(capture, "utf8")).args.slice(-5)).toEqual([
      "run",
      "--rm",
      "--no-deps",
      "-T",
      "migrate",
    ]);
  });
  it("names what is missing, never a value, before calling Docker", () => {
    expect(run("up").output).toContain(`Cannot read ${file}`);
    configure(file, {
      ...settings,
      AUTH_SECRET: "",
      OBJECT_STORAGE_REGION: "<region>",
    });
    const result = run("up");
    expect(result.status).toBe(1);
    expect(result.output).toContain("AUTH_SECRET, OBJECT_STORAGE_REGION");
    expect(result.output).not.toContain("synthetic-secret");
    expect(() => statSync(capture)).toThrow();
  });
  it("warns when other users can read the file", () => {
    configure();
    run("keys");
    chmodSync(file, 0o644);
    expect(run("status").output).toContain(`chmod 600 ${file}`);
  });
  it("creates private keys once and never replaces one", () => {
    configure();
    expect(run("up").output).toContain("production.mjs keys");
    run("keys");
    const kek = join(dirname(file), "keys/kek.bin");
    const index = join(dirname(file), "keys/identity-index.bin");
    const original = readFileSync(kek);
    expect(original).toHaveLength(32);
    expect(statSync(kek).mode & 0o777).toBe(0o600);
    expect(readFileSync(index).equals(original)).toBe(false);
    expect(run("keys").output).toContain("not changed");
    rmSync(index);
    const partial = run("keys");
    expect(partial.status).toBe(1);
    expect(partial.output).toContain("restore the other");
    expect(readFileSync(kek).equals(original)).toBe(true);
  });
  it("sanitizes a missing Docker", () => {
    configure();
    run("keys");
    const result = run("migrate", { PATH: "" });
    expect(result.status).toBe(1);
    expect(result.output).toContain("Production migrations failed");
    expect(result.output).not.toContain("ENOENT");
  });
});

describe("production deploy", () => {
  const password = (digit: string) => digit.repeat(64);
  const bundled = {
    ...settings,
    COMPOSE_PROFILES: "bundled",
    POSTGRES_PASSWORD: password("d"),
    OBJECT_STORAGE_SECRET_ACCESS_KEY: password("e"),
    DATABASE_URL: `postgresql://vintilha_web:${password("a")}@postgres:5432/vintilha`,
    DATABASE_WORKER_URL: `postgresql://vintilha_worker:${password("b")}@postgres:5432/vintilha`,
    DATABASE_MIGRATIONS_URL: `postgresql://vintilha_migrator:${password("c")}@postgres:5432/vintilha`,
    VINTILHA_IMAGE_TAG: "0.0.9",
  };
  type Call = { args: string; tag?: string; web?: string; profiles?: string };
  /** Records every call; one whose arguments contain `failing` exits with an error. */
  const recorder = (failing = "\0") =>
    writeFileSync(
      join(home, "docker"),
      `#!${process.execPath}
const args = process.argv.slice(9).join(" ");
const { VINTILHA_IMAGE_TAG: tag, BUNDLED_WEB_PASSWORD: web, COMPOSE_PROFILES: profiles } = process.env;
require("node:fs").appendFileSync(${JSON.stringify(capture)}, JSON.stringify({ args, tag, web, profiles }) + "\\n");
if (args.includes("pg_dump")) console.log("synthetic dump");
process.exit(args.includes(${JSON.stringify(failing)}) ? 1 : 0);
`,
      { mode: 0o700 },
    );
  const calls = () =>
    readFileSync(capture, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Call);
  const pinned = () => parseEnv(readFileSync(file, "utf8")).VINTILHA_IMAGE_TAG;
  const dumps = () => readdirSync(join(dirname(file), "backups"));

  it("refuses a storage secret that Garage cannot use, before calling Docker", () => {
    configure(file, {
      ...bundled,
      OBJECT_STORAGE_SECRET_ACCESS_KEY: "synthetic-secret",
    });
    run("keys");
    recorder();
    const result = run("deploy", {}, "0.1.0-beta");
    expect(result.status).toBe(1);
    expect(result.output).toContain("OBJECT_STORAGE_SECRET_ACCESS_KEY must");
    expect(result.output).not.toContain("synthetic-secret");
    expect(() => statSync(capture)).toThrow();
  });
  it("needs the storage address only when the storage is external", () => {
    const address = { OBJECT_STORAGE_ENDPOINT: "", OBJECT_STORAGE_REGION: "" };
    configure(file, { ...bundled, ...address });
    run("keys");
    expect(run("up").status).toBe(0);
    // A placeholder left behind would replace the default.
    configure(file, { ...bundled, OBJECT_STORAGE_REGION: "<region>" });
    expect(run("up").output).toContain(`${file}: OBJECT_STORAGE_REGION`);
    configure(file, { ...settings, ...address });
    expect(run("up").output).toContain(
      "OBJECT_STORAGE_ENDPOINT, OBJECT_STORAGE_REGION",
    );
  });
  it("dumps, migrates and only then starts the version it pins", () => {
    configure(file, bundled);
    run("keys");
    recorder();
    const result = run("deploy", {}, "0.1.0-beta");
    expect(result.output).toContain("Version 0.1.0-beta is running.");
    const made = calls();
    expect(made.map(({ args }) => args)).toEqual([
      "pull --quiet",
      "up --detach --wait postgres",
      "exec -T postgres pg_dump -U postgres -Fc vintilha",
      "up --detach --wait postgres garage redis",
      "run --rm --no-deps -T database-bootstrap",
      "run --rm --no-deps -T storage-bootstrap",
      "run --rm --no-deps -T migrate",
      "up --detach --wait --remove-orphans",
      "exec -T caddy caddy reload --config /etc/caddy/Caddyfile",
    ]);
    expect(new Set(made.map(({ tag }) => tag))).toEqual(
      new Set(["0.1.0-beta"]),
    );
    expect(made[0]!.profiles).toBe("bundled,migrations,tools");
    // Only the step that creates the roles receives their passwords.
    expect(made.flatMap(({ args, web }) => (web ? [args] : []))).toEqual([
      "run --rm --no-deps -T database-bootstrap",
    ]);
    expect(pinned()).toBe("0.1.0-beta");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(dumps()).toHaveLength(1);
    const dump = join(dirname(file), "backups", dumps()[0]!);
    expect(readFileSync(dump, "utf8")).toBe("synthetic dump\n");
    expect(statSync(dump).mode & 0o777).toBe(0o600);
  });
  it.each(["pg_dump", "database-bootstrap", "-T migrate"])(
    "keeps the running version when %s fails",
    (step) => {
      configure(file, bundled);
      run("keys");
      recorder(step);
      const result = run("deploy", {}, "0.1.0-beta");
      expect(result.status).toBe(1);
      expect(result.output).toMatch(/services were not updated/iu);
      expect(result.output).not.toContain(password("a"));
      expect(calls().at(-1)!.args).toContain(step);
      expect(pinned()).toBe("0.0.9");
    },
  );
  it("keeps the last five dumps", () => {
    configure(file, bundled);
    run("keys");
    recorder();
    for (let index = 0; index < 6; index++) run("deploy", {}, `0.1.${index}`);
    expect(dumps()).toHaveLength(5);
    expect(dumps().join()).not.toContain("before-0.1.0.");
  });
  it("leaves external services alone", () => {
    configure();
    run("keys");
    recorder();
    expect(run("deploy", {}, "0.1.0-beta").status).toBe(0);
    expect(calls().map(({ args }) => args)).toEqual([
      "pull --quiet",
      "run --rm --no-deps -T migrate",
      "up --detach --wait --remove-orphans",
      "exec -T caddy caddy reload --config /etc/caddy/Caddyfile",
    ]);
    expect(pinned()).toBe("0.1.0-beta");
  });
  it.each(["", "../x", "a b"])("refuses the version %j", (version) => {
    configure();
    run("keys");
    recorder();
    expect(run("deploy", {}, version).output).toContain("deploy <version>");
    expect(() => statSync(capture)).toThrow();
  });
  it("turns the daily backup on through its profile and needs only its credentials", () => {
    const backup = { ...bundled, COMPOSE_PROFILES: "bundled,backup" };
    configure(file, backup);
    expect(run("up").output).toContain(
      "R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, BACKUP_AGE_RECIPIENT",
    );
    const complete = {
      ...backup,
      R2_ACCOUNT_ID: "synthetic",
      R2_ACCESS_KEY_ID: "synthetic",
      R2_SECRET_ACCESS_KEY: "synthetic-secret",
      BACKUP_AGE_RECIPIENT: "age1synthetic",
    };
    configure(file, complete);
    run("keys");
    recorder();
    expect(run("pull").status).toBe(0);
    expect(calls()[0]!.profiles).toBe("bundled,backup,migrations,tools");
    expect(run("backup").status).toBe(0);
    expect(calls().at(-1)!.args).toBe("run --rm --no-deps -T backup run");
    run("backup", {}, "fetch", "postgres/daily/x");
    expect(calls().at(-1)!.args).toBe(
      "run --rm --no-deps -T backup fetch postgres/daily/x",
    );
    configure(file, { ...complete, COMPOSE_PROFILES: "backup" });
    expect(run("up").output).toContain("COMPOSE_PROFILES=bundled,backup");
    configure(file, bundled);
    expect(run("backup").output).toContain("Backup is off");
  });
  it("asks for the bundled services' own credentials", () => {
    configure(file, { ...bundled, POSTGRES_PASSWORD: "" });
    expect(run("up").output).toContain("POSTGRES_PASSWORD");
    configure(file, { ...bundled, DATABASE_URL: settings.DATABASE_URL });
    run("keys");
    const result = run("migrate");
    expect(result.output).toContain("DATABASE_URL needs a password");
    expect(result.output).not.toContain("synthetic-secret");
  });
});

describe("production services", () => {
  it("publishes only its own proxy and, on loopback, the database", () => {
    expect(compose.match(/^ {4}ports:/gmu)).toHaveLength(2);
    expect(service("postgres")).toContain(
      '    ports:\n      - "127.0.0.1:${POSTGRES_HOST_PORT:-5434}:5432"\n    volumes:',
    );
    expect(service("caddy")).toContain(
      "${WEB_BIND_ADDRESS:-127.0.0.1}:${WEB_PORT:-3000}:8080",
    );
  });
  it("points every service at the bundled storage by default", () => {
    const garage = readFileSync(
      join(root, "docker/garage/garage.toml"),
      "utf8",
    );
    expect(garage).toContain('s3_region = "us-east-1"');
    expect(garage).toContain('api_bind_addr = "[::]:3900"');
    for (const name of ["web", "worker", "backup", "storage-bootstrap"]) {
      expect(service(name)).toContain(
        "${OBJECT_STORAGE_ENDPOINT:-http://garage:3900}",
      );
      expect(service(name)).toContain("${OBJECT_STORAGE_REGION:-us-east-1}");
    }
  });
  it("gives each service only its own credentials", () => {
    const [web, worker, migrate] = ["web", "worker", "migrate"].map(service);
    for (const runtime of [web, worker])
      expect(runtime).not.toMatch(/DATABASE_MIGRATIONS|database_migrations/iu);
    expect(web).not.toMatch(/BREVO|DATABASE_WORKER_URL/u);
    expect(worker).not.toMatch(
      /AUTH_SECRET|BRAPI|identity-index| DATABASE_URL/u,
    );
    expect(migrate).toContain("- database_migrations_url");
    expect(migrate).toContain("profiles: [migrations]");
    expect(migrate).not.toMatch(/AUTH_SECRET|kek\.bin/u);
  });
  it("starts the backup only by profile and without the encryption keys", () => {
    const backup = service("backup");
    expect(backup).toContain("profiles: [backup]");
    expect(backup).not.toMatch(/kek|identity-index|AUTH_SECRET|DATABASE_/u);
    for (const name of ["web", "worker"])
      expect(service(name)).not.toMatch(/R2_|BACKUP_|POSTGRES_PASSWORD/u);
  });
  it("starts web and worker with the private area and the server's own key", () => {
    for (const name of ["web", "worker"]) {
      expect(service(name)).not.toContain("profiles:");
      expect(service(name)).toContain("${VINTILHA_APP_ENABLED:-true}");
      expect(service(name)).toContain("kek.bin:ro");
    }
  });
});

describe(".env.example", () => {
  const example = parseEnv(readFileSync(join(root, ".env.example"), "utf8"));
  it("lists every variable the production services receive", () => {
    const used = [...compose.matchAll(/\$\{([A-Z][A-Z0-9_]*)/gu)]
      .map((match) => match[1]!)
      .filter((name) => !["HOME", "VINTILHA_CONFIG_DIR"].includes(name))
      // Taken from the connection URLs by the launcher.
      .filter((name) => !name.startsWith("BUNDLED_"));
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter((name) => !(name in example))).toEqual([]);
  });
  it("lists every variable the server code reads", () => {
    const sources = spawnSync(
      "grep",
      ["-rhoE", "\\benv\\.[A-Z][A-Z0-9_]+", "src"],
      { cwd: root, encoding: "utf8" },
    ).stdout;
    const internal = [
      "NODE_ENV",
      "NEXT_RUNTIME",
      "VINTILHA_LOCAL_BOOTSTRAP",
      "DEVELOPMENT_WEB_ENDPOINT",
    ];
    const missing = [...new Set(sources.trim().split("\n"))]
      .map((name) => name.replace("env.", ""))
      .filter((name) => !(name in example) && !internal.includes(name));
    expect(missing).toEqual([]);
  });
});

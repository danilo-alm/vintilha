import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Compose itself resolves the file: variables, profiles and required values. "config" only reads
// it, so no Docker daemon is needed.
const root = resolve(import.meta.dirname, "../..");
const compose = readFileSync(join(root, "compose.production.yaml"), "utf8");
type Service = {
  environment?: Record<string, string>;
  depends_on?: Record<string, { condition: string; required?: boolean }>;
  ports?: { host_ip: string; published: string }[];
  volumes?: {
    source: string;
    target: string;
    read_only?: boolean;
    bind?: { create_host_path?: boolean };
  }[];
  healthcheck?: Record<string, unknown>;
};
type Model = {
  name: string;
  services: Record<string, Service>;
  volumes: Record<string, { name: string }>;
};

let home: string, values: Record<string, string>;
const config = (changes: Record<string, string> = {}, ...flags: string[]) => {
  const file = join(home, "case.env");
  writeFileSync(
    file,
    Object.entries({ ...values, ...changes })
      .map(([name, value]) => `${name}='${value}'`)
      .join("\n"),
  );
  const result = spawnSync(
    "docker",
    // prettier-ignore
    ["compose", "-f", "compose.production.yaml", "--env-file", file, ...flags, "config", "--format", "json"],
    {
      cwd: root,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: "test",
      },
      encoding: "utf8",
    },
  );
  return { status: result.status, stdout: result.stdout, error: result.stderr };
};
const model = (...args: Parameters<typeof config>) => {
  const result = config(...args);
  expect(result.error).toBe("");
  return JSON.parse(result.stdout) as Model;
};
const external = {
  COMPOSE_PROFILES: "",
  POSTGRES_PASSWORD: "",
  POSTGRES_WEB_PASSWORD: "",
  POSTGRES_WORKER_PASSWORD: "",
  POSTGRES_MIGRATOR_PASSWORD: "",
  DATABASE_URL: "postgresql://web:synthetic@db.example.invalid/db",
  DATABASE_WORKER_URL: "postgresql://worker:synthetic@db.example.invalid/db",
  DATABASE_MIGRATIONS_URL:
    "postgresql://migrator:synthetic@db.example.invalid/db",
};

beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), "vintilha-compose-"));
  const directory = join(home, "configuration");
  const created = spawnSync(
    "sh",
    [join(root, "scripts/new-env.sh"), directory],
    {
      env: { PATH: process.env.PATH, HOME: home, NODE_ENV: "test" },
    },
  );
  expect(created.status).toBe(0);
  values = parseEnv(
    readFileSync(join(directory, "vintilha.env"), "utf8"),
  ) as Record<string, string>;
});
afterAll(() => rmSync(home, { recursive: true, force: true }));

describe("production installation", () => {
  it("starts with what new-env.sh writes, always under the same project name", () => {
    const { name, services, volumes } = model();
    expect(name).toBe("vintilha");
    expect(volumes.postgres_data!.name).toBe("vintilha_postgres_data");
    expect(Object.keys(services).sort()).toEqual([
      "caddy",
      "database-bootstrap",
      "garage",
      "migrate",
      "postgres",
      "redis",
      "web",
      "worker",
    ]);
  });
  it("prepares the database, migrates and only then starts web and worker", () => {
    const { services } = model();
    const completed = "service_completed_successfully";
    expect(services["database-bootstrap"]!.depends_on).toMatchObject({
      postgres: { condition: "service_healthy" },
    });
    expect(services.migrate!.depends_on).toMatchObject({
      "database-bootstrap": { condition: completed },
    });
    for (const name of ["web", "worker"])
      expect(services[name]!.depends_on).toMatchObject({
        migrate: { condition: completed },
        garage: { condition: "service_healthy" },
        redis: { condition: "service_healthy" },
      });
  });
  it("builds each connection from the password of its role", () => {
    const { services } = model();
    const url = (service: string, name: string) => {
      const { username, password, host, pathname } = new URL(
        services[service]!.environment![name]!,
      );
      return [username, password, host, pathname];
    };
    const at = ["postgres:5432", "/vintilha"];
    expect(url("web", "DATABASE_URL")).toEqual([
      "vintilha_web",
      values.POSTGRES_WEB_PASSWORD,
      ...at,
    ]);
    expect(url("worker", "DATABASE_WORKER_URL")).toEqual([
      "vintilha_worker",
      values.POSTGRES_WORKER_PASSWORD,
      ...at,
    ]);
    expect(url("migrate", "DATABASE_MIGRATIONS_URL")).toEqual([
      "vintilha_migrator",
      values.POSTGRES_MIGRATOR_PASSWORD,
      ...at,
    ]);
    expect(services["database-bootstrap"]!.environment).toMatchObject({
      DEVELOPMENT_WEB_PASSWORD: values.POSTGRES_WEB_PASSWORD,
      DEVELOPMENT_WORKER_PASSWORD: values.POSTGRES_WORKER_PASSWORD,
      DEVELOPMENT_MIGRATOR_PASSWORD: values.POSTGRES_MIGRATOR_PASSWORD,
    });
  });
  it("uses an external PostgreSQL through its URLs, without the bundled services", () => {
    const { services } = model(external);
    expect(Object.keys(services).sort()).toEqual([
      "caddy",
      "migrate",
      "web",
      "worker",
    ]);
    // Compose ignores the absent preparation.
    expect(services.migrate!.depends_on).toMatchObject({
      "database-bootstrap": { required: false },
    });
    expect(services.web!.environment!.DATABASE_URL).toBe(external.DATABASE_URL);
    expect(services.worker!.environment!.DATABASE_WORKER_URL).toBe(
      external.DATABASE_WORKER_URL,
    );
    expect(services.migrate!.environment!.DATABASE_MIGRATIONS_URL).toBe(
      external.DATABASE_MIGRATIONS_URL,
    );
  });
  it.each([
    "APP_URL",
    "AUTH_SECRET",
    "INSTALLATION_ID",
    "POSTGRES_WEB_PASSWORD",
    "POSTGRES_WORKER_PASSWORD",
    "POSTGRES_MIGRATOR_PASSWORD",
    "OBJECT_STORAGE_BUCKET",
    "OBJECT_STORAGE_ACCESS_KEY_ID",
    "OBJECT_STORAGE_SECRET_ACCESS_KEY",
  ])("stops and names %s when it is empty, never a value", (name) => {
    const result = config({ [name]: "" });
    expect(result.status).not.toBe(0);
    expect(result.error).toContain(`Set ${name}`);
    expect(result.error).not.toContain(values.POSTGRES_PASSWORD);
  });
});

describe("production services", () => {
  const all = () => model({}, "--profile", "*").services;
  it("mounts each key read-only and never creates a missing one", () => {
    const services = all();
    const mounted = (name: string) =>
      (services[name]!.volumes ?? []).filter(({ target }) =>
        target.startsWith("/run/vintilha-keys/"),
      );
    for (const name of Object.keys(services))
      for (const key of mounted(name)) {
        expect(key.source.startsWith(values.VINTILHA_CONFIG_DIR!)).toBe(true);
        expect(key.read_only).toBe(true);
        // Compose leaves "false" out of its output, and fills in "true" for the short syntax.
        expect(key.bind?.create_host_path ?? false).toBe(false);
      }
    const count = Object.keys(services).map((name) => [
      name,
      mounted(name).length,
    ]);
    expect(Object.fromEntries(count.filter(([, total]) => total))).toEqual({
      web: 2,
      worker: 1,
      "provision-admin": 2,
      "provision-user": 2,
    });
  });
  it("gives each service only its own credentials", () => {
    const services = all();
    const received = (name: string) =>
      Object.keys(services[name]!.environment ?? {}).join(" ");
    for (const name of ["web", "worker"]) {
      expect(received(name)).not.toMatch(
        /DATABASE_MIGRATIONS|DATABASE_ADMIN|POSTGRES_|R2_|BACKUP_/u,
      );
      expect(JSON.stringify(services[name])).not.toContain(
        values.POSTGRES_MIGRATOR_PASSWORD,
      );
      expect(services[name]!.environment!.VINTILHA_APP_ENABLED).toBe("true");
    }
    expect(received("web")).not.toMatch(/BREVO|DATABASE_WORKER_URL/u);
    expect(received("worker")).not.toMatch(/AUTH_|BRAPI|(?:^| )DATABASE_URL/u);
    expect(received("migrate").split(" ").sort()).toEqual([
      "DATABASE_MIGRATIONS_URL",
      "NODE_ENV",
    ]);
    expect(received("backup")).not.toMatch(/KEK|AUTH_|DATABASE_/u);
  });
  it("starts the backup only by profile", () => {
    expect(model().services).not.toHaveProperty("backup");
    expect(
      model({ COMPOSE_PROFILES: "bundled,backup" }).services,
    ).toHaveProperty("backup");
  });
  it("publishes only its own proxy and the database, both on loopback", () => {
    const published = (services: Record<string, Service>) =>
      Object.fromEntries(
        Object.entries(services).flatMap(([name, { ports }]) =>
          ports
            ? [[name, ports.map((port) => `${port.host_ip}:${port.published}`)]]
            : [],
        ),
      );
    expect(published(all())).toEqual({
      caddy: ["127.0.0.1:3000"],
      postgres: ["127.0.0.1:5434"],
    });
    // A setting moves the database's port, never its address.
    expect(
      published(model({ POSTGRES_HOST_PORT: "5999" }).services).postgres,
    ).toEqual(["127.0.0.1:5999"]);
    expect(compose).toContain('"127.0.0.1:${POSTGRES_HOST_PORT:-5434}:5432"');
  });
  it("points every service at the bundled storage by default", () => {
    const garage = readFileSync(
      join(root, "docker/garage/garage.toml"),
      "utf8",
    );
    expect(garage).toContain('s3_region = "us-east-1"');
    expect(garage).toContain('api_bind_addr = "[::]:3900"');
    const services = all();
    for (const name of ["web", "worker", "backup"])
      expect(services[name]!.environment).toMatchObject({
        OBJECT_STORAGE_ENDPOINT: "http://garage:3900",
        OBJECT_STORAGE_REGION: "us-east-1",
      });
  });
  it("checks the stores often only while starting, so an idle server stays idle", () => {
    const services = all();
    for (const name of ["postgres", "garage", "redis"])
      expect(services[name]!.healthcheck).toMatchObject({
        interval: "30s",
        start_interval: "1s",
      });
  });
});

describe(".env.example", () => {
  const example = parseEnv(readFileSync(join(root, ".env.example"), "utf8"));
  it("lists every variable the production services receive", () => {
    const used = [...compose.matchAll(/\$\{([A-Z][A-Z0-9_]*)/gu)]
      .map((match) => match[1]!)
      .filter((name) => name !== "HOME");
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

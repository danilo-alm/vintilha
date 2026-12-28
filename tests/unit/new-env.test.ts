import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const script = join(root, "scripts/new-env.sh");
const hex = /^[a-f0-9]{64}$/u;
const databases = [
  ["DATABASE_URL", "vintilha_web"],
  ["DATABASE_WORKER_URL", "vintilha_worker"],
  ["DATABASE_MIGRATIONS_URL", "vintilha_migrator"],
] as const;

let home: string, directory: string, file: string;
const run = (...args: string[]) => {
  const result = spawnSync("sh", [script, ...args], {
    env: { PATH: process.env.PATH, HOME: home, NODE_ENV: "test" },
    encoding: "utf8",
  });
  return { status: result.status, output: result.stdout + result.stderr };
};
const values = () => parseEnv(readFileSync(file, "utf8"));

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "vintilha-new-env-"));
  directory = join(home, ".config/vintilha");
  file = join(directory, "vintilha.env");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("scripts/new-env.sh", () => {
  it("writes a private configuration with every secret", () => {
    const result = run(directory);
    expect(result.status).toBe(0);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(directory).mode & 0o777).toBe(0o700);
    const env = values();
    const secrets = [
      env.AUTH_SECRET!,
      env.POSTGRES_PASSWORD!,
      env.OBJECT_STORAGE_SECRET_ACCESS_KEY!,
      ...databases.map(([name, role]) => {
        const url = new URL(env[name]!);
        expect(url.username).toBe(role);
        expect(url.host).toBe("postgres:5432");
        return url.password;
      }),
    ];
    for (const secret of secrets) expect(secret).toMatch(hex);
    expect(new Set(secrets).size).toBe(secrets.length);
    expect(env.OBJECT_STORAGE_ACCESS_KEY_ID).toMatch(/^GK[a-f0-9]{32}$/u);
    expect(env.INSTALLATION_ID).toMatch(
      /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u,
    );
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.COMPOSE_PROFILES).toBe("bundled");
    expect(readdirSync(directory).sort()).toEqual(["keys", "vintilha.env"]);
    // Nothing secret reaches the terminal.
    for (const secret of secrets) expect(result.output).not.toContain(secret);
  });

  it("creates both keys as private files, outside the configuration", () => {
    run(directory);
    const keys = ["kek.bin", "identity-index.bin"].map((name) => {
      const path = join(directory, "keys", name);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      return readFileSync(path);
    });
    for (const key of keys) {
      expect(key).toHaveLength(32);
      expect(readFileSync(file, "utf8")).not.toContain(key.toString("hex"));
    }
    expect(keys[0]!.equals(keys[1]!)).toBe(false);
  });

  it.each(["kek.bin", "identity-index.bin"])(
    "refuses to write a configuration beside an existing %s",
    (name) => {
      run(directory);
      const path = join(directory, "keys", name);
      const original = readFileSync(path);
      rmSync(file);
      for (const other of readdirSync(dirname(path)))
        if (other !== name) rmSync(join(dirname(path), other));
      const result = run(directory);
      expect(result.status).toBe(1);
      expect(result.output).toContain(`${name} already exists`);
      expect(existsSync(file)).toBe(false);
      expect(readFileSync(path).equals(original)).toBe(true);
    },
  );

  it("keeps every variable of the example", () => {
    run(directory);
    const example = parseEnv(readFileSync(join(root, ".env.example"), "utf8"));
    expect(Object.keys(values())).toEqual(Object.keys(example));
  });

  it("is accepted by the production launcher as it is", () => {
    run(directory);
    writeFileSync(join(home, "docker"), "#!/bin/sh\nexit 0\n", { mode: 0o700 });
    const up = spawnSync(
      process.execPath,
      [join(root, "scripts/production.mjs"), "status"],
      { env: { PATH: home, HOME: home, NODE_ENV: "test" }, encoding: "utf8" },
    );
    expect(up.stderr).toBe("");
    expect(up.status).toBe(0);
  });

  it("takes the address of a server, and the port of a local one", () => {
    expect(run(directory, "https://vintilha.example.invalid").status).toBe(0);
    expect(values().APP_URL).toBe("https://vintilha.example.invalid");
    expect(values().WEB_PORT).toBe("3000");
    rmSync(directory, { recursive: true });
    expect(run(directory, "http://localhost:8080").status).toBe(0);
    expect(values().APP_URL).toBe("http://localhost:8080");
    expect(values().WEB_PORT).toBe("8080");
  });

  it.each([
    "http://vintilha.example.invalid",
    "http://localhost",
    "https://vintilha.example.invalid/",
    "https://vintilha.example.invalid/app",
    "https://a|b.example.invalid",
    "vintilha.example.invalid",
  ])("refuses the address %s and writes nothing", (url) => {
    expect(run(directory, url).status).toBe(1);
    expect(existsSync(directory)).toBe(false);
  });

  it("never overwrites a configuration", () => {
    run(directory);
    const original = readFileSync(file, "utf8");
    const result = run(directory);
    expect(result.status).toBe(1);
    expect(result.output).toContain("already exists");
    expect(readFileSync(file, "utf8")).toBe(original);
  });
});

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const script = join(root, "scripts/new-env.sh");
const hex = /^[a-f0-9]{64}$/u;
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
      env.POSTGRES_WEB_PASSWORD!,
      env.POSTGRES_WORKER_PASSWORD!,
      env.POSTGRES_MIGRATOR_PASSWORD!,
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

  it("needs no Node.js", () => {
    const tools = join(home, "tools");
    mkdirSync(tools);
    for (const tool of [
      "cat",
      "dirname",
      "mkdir",
      "mv",
      "openssl",
      "rm",
    ].concat(["sed", "tr", "uname", "id", "uuidgen"])) {
      const path = spawnSync("sh", ["-c", `command -v ${tool}`], {
        encoding: "utf8",
      }).stdout.trim();
      if (path) symlinkSync(path, join(tools, tool));
    }
    const result = spawnSync("/bin/sh", [script, directory], {
      env: { PATH: tools, HOME: home, NODE_ENV: "test" },
      encoding: "utf8",
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("tells Compose where the keys are only when it is not the default place", () => {
    run(directory);
    expect(values().VINTILHA_CONFIG_DIR).toBe("");
    const other = join(home, "other place");
    expect(run(other).status).toBe(0);
    const text = readFileSync(join(other, "vintilha.env"), "utf8");
    expect(parseEnv(text).VINTILHA_CONFIG_DIR).toBe(other);
    expect(run(join(home, "a$b")).output).toContain("Choose a directory");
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

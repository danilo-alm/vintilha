import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
let home: string, directory: string, file: string, capture: string;

/** Stands in for Docker: records each call, and fails the one that contains `failing`. */
const docker = ({ failing = "\0", services = "web postgres" } = {}) =>
  writeFileSync(
    join(home, "docker"),
    `#!${process.execPath}
const args = process.argv.slice(2);
const call = args.slice(5).join(" ");
require("node:fs").appendFileSync(${JSON.stringify(capture)}, JSON.stringify({ call, options: args.slice(0, 5), tag: process.env.VINTILHA_IMAGE_TAG }) + "\\n");
if (call === "config --services") console.log(${JSON.stringify(services)}.replace(" ", "\\n"));
if (call.includes("pg_dump")) console.log("synthetic dump");
process.exit(call.includes(${JSON.stringify(failing)}) ? 1 : 0);
`,
    { mode: 0o700 },
  );
const deploy = (...args: string[]) =>
  spawnSync("sh", [join(root, "scripts/deploy.sh"), ...args], {
    env: {
      PATH: `${home}:${process.env.PATH}`,
      HOME: home,
      NODE_ENV: "test",
    },
    encoding: "utf8",
  });
const calls = () =>
  readFileSync(capture, "utf8")
    .trim()
    .split("\n")
    .map(
      (line) =>
        JSON.parse(line) as { call: string; options: string[]; tag: string },
    );
const pinned = () => parseEnv(readFileSync(file, "utf8")).VINTILHA_IMAGE_TAG;
const dumps = () => readdirSync(join(directory, "backups")).sort();

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "vintilha-deploy-"));
  directory = join(home, ".config/vintilha");
  file = join(directory, "vintilha.env");
  capture = join(home, "calls");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    file,
    "APP_URL=synthetic\nVINTILHA_IMAGE_TAG=0.0.9\nLAST=kept\n",
    { mode: 0o600 },
  );
  docker();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("scripts/deploy.sh", () => {
  it("copies the database, migrates and only then starts the version it pins", () => {
    const result = deploy("0.1.0-beta");
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Version 0.1.0-beta is running.");
    expect(calls().map(({ call }) => call)).toEqual([
      "config --services",
      "pull --quiet",
      "up -d --wait postgres",
      "exec -T postgres pg_dump -U postgres -Fc vintilha",
      "run --rm -T migrate",
      "up -d --wait --remove-orphans",
      "exec -T caddy caddy reload --config /etc/caddy/Caddyfile",
    ]);
    for (const { options, tag } of calls()) {
      expect(options).toEqual([
        "compose",
        "-f",
        "compose.production.yaml",
        "--env-file",
        file,
      ]);
      expect(tag).toBe("0.1.0-beta");
    }
    expect(parseEnv(readFileSync(file, "utf8"))).toEqual({
      APP_URL: "synthetic",
      LAST: "kept",
      VINTILHA_IMAGE_TAG: "0.1.0-beta",
    });
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(dumps()).toHaveLength(1);
    const dump = join(directory, "backups", dumps()[0]!);
    expect(readFileSync(dump, "utf8")).toBe("synthetic dump\n");
    expect(statSync(dump).mode & 0o777).toBe(0o600);
  });
  it.each(["config", "pull", "pg_dump", "migrate"])(
    "keeps the running version when %s fails",
    (step) => {
      docker({ failing: step });
      expect(deploy("0.1.0-beta").status).not.toBe(0);
      expect(calls().at(-1)!.call).toContain(step);
      expect(pinned()).toBe("0.0.9");
      if (step === "pg_dump") expect(dumps()).toEqual([]);
    },
  );
  it("keeps the five most recent copies", () => {
    const backups = join(directory, "backups");
    mkdirSync(backups);
    for (const day of [1, 2, 3, 4, 5, 6])
      writeFileSync(
        join(backups, `2026-01-0${day}T03-00-00Z-before-0.0.${day}.dump`),
        "",
      );
    expect(deploy("0.1.0-beta").status).toBe(0);
    expect(dumps()).toHaveLength(5);
    expect(dumps()[0]).toContain("before-0.0.3.dump");
    expect(dumps()[4]).toContain("before-0.1.0-beta.dump");
  });
  it("leaves an external database alone", () => {
    docker({ services: "web worker" });
    expect(deploy("0.1.0-beta").status).toBe(0);
    expect(calls().map(({ call }) => call)).toEqual([
      "config --services",
      "pull --quiet",
      "run --rm -T migrate",
      "up -d --wait --remove-orphans",
      "exec -T caddy caddy reload --config /etc/caddy/Caddyfile",
    ]);
    expect(existsSync(join(directory, "backups"))).toBe(false);
    expect(pinned()).toBe("0.1.0-beta");
  });
  it.each(["", "../x", "a b", "-x"])("refuses the version %j", (version) => {
    const result = deploy(version);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Usage: scripts/deploy.sh VERSION");
    expect(existsSync(capture)).toBe(false);
  });
});

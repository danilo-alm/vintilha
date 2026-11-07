import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
beforeAll(() => {
  execFileSync(process.execPath, ["scripts/build-homolog-tools.mjs"], {
    cwd: root,
  });
});

describe("homologation without host dependencies", () => {
  it.each([
    "prepare",
    "up",
    "status",
    "down",
    "check",
    "provision",
    "provision-admin",
  ])("runs homolog:%s from a checkout without node_modules", (action) => {
    const directory = mkdtempSync(join(tmpdir(), "vintilha-homolog-host-"));
    try {
      mkdirSync(join(directory, "scripts"));
      copyFileSync(
        join(root, "scripts/homolog.mjs"),
        join(directory, "scripts/homolog.mjs"),
      );
      copyFileSync(
        join(root, "homolog.env.example"),
        join(directory, "homolog.env.example"),
      );
      const manifest = JSON.parse(
        readFileSync(join(root, "package.json"), "utf8"),
      );
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({ scripts: manifest.scripts }),
      );
      writeFileSync(
        join(directory, ".env.homolog"),
        "APP_URL=https://synthetic.example.invalid\nVINTILHA_IMAGE_TAG=sha-synthetic\n",
      );
      const capture = join(directory, "docker-calls.jsonl");
      writeFileSync(
        join(directory, "docker"),
        `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(capture)}, JSON.stringify(args) + "\\n");
if (args[0] === "create") process.stdout.write("synthetic-container");
if (args[0] === "cp") fs.copyFileSync(${JSON.stringify(join(root, "dist/homolog-tools/host-cli.mjs"))}, args[2]);
if (args[0] === "compose" && args.includes("run") && args.at(-1).startsWith("provision")) {
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => fs.writeFileSync(${JSON.stringify(join(directory, "input.json"))}, input));
}
`,
        { mode: 0o700 },
      );
      const input = {
        email: "synthetic@example.invalid",
        name: "Synthetic Person",
        password: "Synthetic credential 2026!",
      };
      const run = spawnSync("npm", ["run", `homolog:${action}`], {
        cwd: directory,
        env: {
          PATH: [directory, dirname(process.execPath), process.env.PATH].join(
            ":",
          ),
          NODE_ENV: "test",
          VINTILHA_CLI_LOCALE: "en",
        },
        input: JSON.stringify(input),
        encoding: "utf8",
        timeout: 15000,
      });
      expect(run.status, run.stderr).toBe(0);
      expect(run.stdout + run.stderr).not.toContain(input.password);
      const calls = readFileSync(capture, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as string[]);
      const image = "ghcr.io/danilo-alm/vintilha-tools:sha-synthetic";
      expect(calls).toContainEqual(["pull", image]);
      expect(calls).toContainEqual(["create", image]);
      expect(calls).toContainEqual(["rm", "synthetic-container"]);
      const key = readFileSync(join(directory, ".secrets/homolog/kek.bin"));
      expect(key.length).toBe(32);
      const extracted = calls.find((call) => call[0] === "cp")![2]!;
      expect(existsSync(dirname(extracted))).toBe(false);
      for (const call of calls.filter((call) => call[0] === "compose")) {
        expect(call).toContain("compose.homolog.yaml");
        expect(call).not.toContain("--build");
      }
      if (action.startsWith("provision"))
        expect(
          JSON.parse(readFileSync(join(directory, "input.json"), "utf8")),
        ).toEqual(input);
      if (action === "prepare") {
        const repeated = spawnSync(
          process.execPath,
          ["scripts/homolog.mjs", "prepare"],
          {
            cwd: directory,
            env: {
              PATH: [
                directory,
                dirname(process.execPath),
                process.env.PATH,
              ].join(":"),
              NODE_ENV: "test",
            },
            encoding: "utf8",
          },
        );
        expect(repeated.status, repeated.stderr).toBe(0);
        expect(
          readFileSync(join(directory, ".secrets/homolog/kek.bin")),
        ).toEqual(key);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each(["production", "invalid-input"])(
    "the standalone bundle rejects %s before private configuration or Docker",
    (scenario) => {
      const directory = mkdtempSync(join(tmpdir(), "vintilha-homolog-reject-"));
      try {
        copyFileSync(
          join(root, "dist/homolog-tools/host-cli.mjs"),
          join(directory, "host-cli.mjs"),
        );
        const run = spawnSync(
          process.execPath,
          ["host-cli.mjs", "homolog", "provision-admin"],
          {
            cwd: directory,
            env: {
              NODE_ENV: scenario === "production" ? "production" : "test",
              VINTILHA_CLI_LOCALE: "en",
              PATH: "",
            },
            input: JSON.stringify({
              name: "Synthetic",
              email: "synthetic@example.invalid",
              password: "short",
            }),
            encoding: "utf8",
          },
        );
        expect(run.status).toBe(1);
        expect(run.stderr).toContain(
          scenario === "production"
            ? "production is refused"
            : "password field is too short",
        );
        expect(run.stderr).not.toContain("synthetic@example.invalid");
        expect(run.stderr).not.toContain("Cannot find");
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
  );

  it("removes the stopped container and temporary directory if extraction fails", () => {
    const directory = mkdtempSync(join(tmpdir(), "vintilha-homolog-cleanup-"));
    try {
      writeFileSync(
        join(directory, ".env.homolog"),
        "VINTILHA_IMAGE_TAG=sha-synthetic\n",
      );
      const capture = join(directory, "calls.jsonl");
      writeFileSync(
        join(directory, "docker"),
        `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(capture)}, JSON.stringify(args) + "\\n");
if(args[0] === "create") process.stdout.write("synthetic-container");
if(args[0] === "cp") process.exit(1);
`,
        { mode: 0o700 },
      );
      const run = spawnSync(
        process.execPath,
        [join(root, "scripts/homolog.mjs"), "prepare"],
        {
          cwd: directory,
          env: { PATH: directory, NODE_ENV: "test" },
          encoding: "utf8",
        },
      );
      expect(run.status).toBe(1);
      const calls = readFileSync(capture, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as string[]);
      expect(calls.at(-1)).toEqual(["rm", "synthetic-container"]);
      expect(
        existsSync(dirname(calls.find((call) => call[0] === "cp")![2]!)),
      ).toBe(false);
      expect(run.stderr).toContain(
        "No host dependency installation is required",
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("rejects the retired workspace command before pruning existing dependencies", () => {
    const directory = mkdtempSync(
      join(tmpdir(), "vintilha-retired-workspace-"),
    );
    try {
      const manifest = JSON.parse(
        readFileSync(join(root, "package.json"), "utf8"),
      );
      expect(manifest.workspaces).toBeUndefined();
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({ name: "synthetic-fixture", version: "1.0.0" }),
      );
      writeFileSync(
        join(directory, "package-lock.json"),
        JSON.stringify({
          name: "synthetic-fixture",
          version: "1.0.0",
          lockfileVersion: 3,
          packages: { "": { name: "synthetic-fixture", version: "1.0.0" } },
        }),
      );
      mkdirSync(join(directory, "node_modules"));
      writeFileSync(join(directory, "node_modules/sentinel"), "synthetic");
      const run = spawnSync(
        "npm",
        [
          "ci",
          "--workspace=@vintilha/homolog-cli",
          "--include-workspace-root=false",
          "--offline",
          "--ignore-scripts",
          "--cache",
          join(directory, "cache"),
          "--logs-dir",
          join(directory, "logs"),
        ],
        { cwd: directory, encoding: "utf8", timeout: 15000 },
      );
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("No workspaces found");
      expect(
        readFileSync(join(directory, "node_modules/sentinel"), "utf8"),
      ).toBe("synthetic");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const dependencies = (path: string): Record<string, string> =>
  JSON.parse(read(path)).dependencies;
/** The `name@version` keys of the lockfile's packages. pnpm's own come in a document before them. */
const locked = (path: string) => {
  const text = read(path);
  const packages = text
    .slice(text.lastIndexOf("\npackages:\n"))
    .split("\nsnapshots:\n")[0]!;
  return [...packages.matchAll(/^ {2}'?([^\s'][^']*?)'?:$/gmu)].map(
    ([, name]) => name!,
  );
};
const stage = (name: string) =>
  read("Dockerfile")
    .split(/^FROM /mu)
    .find((text) => new RegExp(`^\\S+ AS ${name}\\n`, "u").test(text)) ?? "";

describe.each(["tools/worker-runtime", "tools/homolog-runtime"])(
  "%s",
  (folder) => {
    it("installs the versions the rest of the repository is tested with", () => {
      const declared = dependencies("package.json");
      for (const [name, version] of Object.entries(
        dependencies(`${folder}/package.json`),
      ))
        expect(declared[name], name).toBe(version);
      const tested = locked("pnpm-lock.yaml");
      const installed = locked(`${folder}/pnpm-lock.yaml`);
      expect(installed.length).toBeGreaterThan(0);
      expect(installed.filter((name) => !tested.includes(name))).toEqual([]);
    });

    it("leaves out what only the web and the tests use", () => {
      for (const name of locked(`${folder}/pnpm-lock.yaml`))
        expect(name).not.toMatch(/^(?:next|vitest|jsdom|react-dom)@/u);
    });
  },
);

describe("worker bundle", () => {
  beforeAll(() => {
    execFileSync(process.execPath, ["scripts/build-worker.mjs"], { cwd: root });
  });

  it("imports only what its image installs", () => {
    const installed = Object.keys(
      dependencies("tools/worker-runtime/package.json"),
    );
    for (const entry of ["worker", "check-worker"])
      for (const match of read(`dist/${entry}.mjs`).matchAll(
        /^(?:import|\} from|export).*?"([^"./][^"]*)";$/gmu,
      )) {
        const name = match[1]!;
        if (name.startsWith("node:")) continue;
        expect(installed).toContain(
          name
            .split("/")
            .slice(0, name.startsWith("@") ? 2 : 1)
            .join("/"),
        );
      }
  });

  it("loads and stops at the missing configuration", () => {
    const result = spawnSync(process.execPath, ["dist/worker.mjs"], {
      cwd: root,
      env: { NODE_ENV: "production" },
      encoding: "utf8",
    });
    expect(result.stderr).toBe(
      "Worker unavailable; verify restricted configuration and operational migrations.\n",
    );
    expect(result.status).toBe(1);
  });
});

describe("Dockerfile", () => {
  it("keeps the pnpm store out of every layer", () => {
    const commands = read("Dockerfile")
      .replaceAll("\\\n", " ")
      .split("\n")
      .filter((line) => line.includes("pnpm install"));
    expect(commands.length).toBeGreaterThan(0);
    for (const line of commands)
      expect(line).toContain("--mount=type=cache,id=pnpm");
  });

  it("gives the worker only the headless browser", () => {
    expect(stage("worker-base")).toMatch(
      /cli\.js install chromium-headless-shell\b/u,
    );
    expect(stage("worker-base")).not.toMatch(/^[^#]*--with-deps/mu);
  });

  it("takes only pg_dump from the PostgreSQL image", () => {
    expect(stage("backup")).toMatch(/^alpine:/u);
    expect(stage("backup")).toContain("/usr/local/bin/pg_dump");
  });
});

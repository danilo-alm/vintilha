import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const output = resolve(root, "dist/homolog-tools");
const entries = [
  "prepare-development-keys",
  "bootstrap-development",
  "migrate-synthetic",
  "migrate-production",
  "provision-user",
  "provision-admin",
];

beforeAll(() => {
  execFileSync(process.execPath, ["scripts/build-homolog-tools.mjs"], {
    cwd: root,
  });
});

describe("homologation tools distribution", () => {
  it("bundles each operational entry and declares its external packages", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(root, "tools/homolog-runtime/package.json"), "utf8"),
    ) as { dependencies: Record<string, string> };
    for (const entry of entries) {
      const bundle = readFileSync(resolve(output, `${entry}.mjs`), "utf8");
      expect(bundle.length).toBeGreaterThan(0);
      for (const match of bundle.matchAll(
        /\bfrom "([^"]+)"|\bimport\("([^"]+)"\)/gu,
      )) {
        const imported = match[1] ?? match[2];
        if (!imported || imported.startsWith("node:")) continue;
        const packageName = imported.startsWith("@")
          ? imported.split("/").slice(0, 2).join("/")
          : imported.split("/")[0];
        expect(Object.keys(manifest.dependencies)).toContain(packageName);
      }
    }
  });

  it("production bundle refuses missing secret without credential fallback", () => {
    const result = spawnSync(
      process.execPath,
      [resolve(output, "migrate-production.mjs")],
      {
        env: {
          NODE_ENV: "production",
          DATABASE_URL: "synthetic-secret",
          DATABASE_MIGRATIONS_URL: "synthetic-secret",
        },
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Production migrations failed");
    expect(result.stderr).not.toContain("synthetic-secret");
  });

  it.each([
    ["prepare-development-keys", []],
    ["bootstrap-development", ["database"]],
    ["migrate-synthetic", []],
  ])("%s still rejects operational use in production", (entry, args) => {
    const result = spawnSync(
      process.execPath,
      [resolve(output, `${entry}.mjs`), ...args],
      {
        env: {
          ...process.env,
          NODE_ENV: "production",
          DATABASE_MIGRATIONS_URL:
            "postgres://synthetic-secret@example.invalid/db",
          VINTILHA_LOCAL_BOOTSTRAP: "true",
          VINTILHA_SYNTHETIC_DATABASE: "true",
        },
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).not.toContain("synthetic-secret");
  });
});

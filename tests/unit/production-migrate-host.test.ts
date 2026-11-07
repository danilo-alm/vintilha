import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
describe("production migration host command", () => {
  it.each([0, 1])(
    "runs a disposable service without host dependencies (exit %s)",
    (status) => {
      const directory = mkdtempSync(join(tmpdir(), "vintilha-prod-migrate-"));
      try {
        copyFileSync(
          join(root, "scripts/production-migrate.mjs"),
          join(directory, "launcher.mjs"),
        );
        writeFileSync(join(directory, ".env.production"), "");
        const capture = join(directory, "args.json");
        writeFileSync(
          join(directory, "docker"),
          `#!${process.execPath}
require("node:fs").writeFileSync(${JSON.stringify(capture)}, JSON.stringify(process.argv.slice(2)));
console.error("postgres://synthetic-secret@example.invalid/db");
process.exit(${status});
`,
          { mode: 0o700 },
        );
        const result = spawnSync(process.execPath, ["launcher.mjs"], {
          cwd: directory,
          env: { PATH: directory, NODE_ENV: "test" },
          encoding: "utf8",
        });
        expect(result.status).toBe(status);
        expect(result.stdout + result.stderr).not.toContain("synthetic-secret");
        expect(JSON.parse(readFileSync(capture, "utf8"))).toEqual([
          "compose",
          "--env-file",
          ".env.production",
          "--project-name",
          "vintilha",
          "--file",
          "compose.production.yaml",
          "--profile",
          "migrations",
          "run",
          "--rm",
          "--no-deps",
          "-T",
          "migrate",
        ]);
        expect(result.stdout + result.stderr).toContain(
          status
            ? "Services were not updated"
            : "Private production data remains blocked",
        );
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
  );
  it("sanitizes missing Docker failures", () => {
    const result = spawnSync(
      process.execPath,
      [join(root, "scripts/production-migrate.mjs")],
      { env: { PATH: "", NODE_ENV: "test" }, encoding: "utf8" },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Production migrations failed");
    expect(result.stderr).not.toContain("ENOENT");
  });
  it("keeps the secret and migration profile exclusive to the tools service", () => {
    const compose = readFileSync(join(root, "compose.production.yaml"), "utf8");
    const migrate = compose.split("  migrate:\n")[1]!.split("  web:\n")[0]!;
    const runtimes = compose.split("  web:\n")[1]!.split("\nsecrets:\n")[0]!;
    expect(migrate).toContain("profiles: [migrations]");
    expect(migrate).toContain(
      "${VINTILHA_IMAGE_REPOSITORY:-ghcr.io/danilo-alm/vintilha}-tools:${VINTILHA_IMAGE_TAG:-latest}",
    );
    expect(migrate).toContain('restart: "no"');
    expect(migrate).toContain("NODE_ENV: production");
    expect(migrate).toContain("migrate-production.mjs");
    expect(migrate).toContain("- database_migrations_url");
    expect(runtimes).not.toMatch(
      /database_migrations_url|DATABASE_MIGRATIONS|depends_on|migrate-production/u,
    );
    expect(
      JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts[
        "prod:migrate"
      ],
    ).toBe("node scripts/production-migrate.mjs");
  });
});

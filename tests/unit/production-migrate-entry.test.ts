import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), migrate: vi.fn() }));
vi.mock("node:fs/promises", () => ({ readFile: mocks.read }));
vi.mock("@/adapters/postgres/migrate", () => ({
  migrateProductionDatabase: mocks.migrate,
}));
const previousExit = process.exitCode;
beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DATABASE_URL", "synthetic-runtime-secret");
  vi.stubEnv("DATABASE_MIGRATIONS_URL", "synthetic-env-secret");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.read.mockResolvedValue(
    "postgres://synthetic-file-secret@example.invalid/db\n",
  );
  process.exitCode = undefined;
});
afterEach(() => {
  process.exitCode = previousExit;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("production migration image entry", () => {
  it("reads only the fixed secret mount and passes an explicit production configuration", async () => {
    await import("../../scripts/migrate-production.mjs");
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith(
      "/run/secrets/database_migrations_url",
      "utf8",
    );
    expect(mocks.migrate).toHaveBeenCalledWith(
      {
        NODE_ENV: "production",
        DATABASE_MIGRATIONS_URL:
          "postgres://synthetic-file-secret@example.invalid/db\n",
      },
      expect.stringMatching(/\/migrations$/u),
    );
    expect(process.exitCode).toBeUndefined();
    expect(console.log).toHaveBeenCalledWith(
      "Production migrations applied. Private production data remains blocked.",
    );
  });
  it.each(["read", "migrate"] as const)(
    "sanitizes %s failures without falling back to environment credentials",
    async (step) => {
      mocks[step].mockRejectedValue(new Error("synthetic-secret"));
      await import("../../scripts/migrate-production.mjs");
      expect(process.exitCode).toBe(1);
      expect(console.error).toHaveBeenCalledOnce();
      expect(vi.mocked(console.error).mock.calls[0]![0]).not.toContain(
        "synthetic-secret",
      );
      expect(console.log).not.toHaveBeenCalled();
      if (step === "read") expect(mocks.migrate).not.toHaveBeenCalled();
    },
  );
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ migrate: vi.fn() }));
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
  process.exitCode = undefined;
});
afterEach(() => {
  process.exitCode = previousExit;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("production migration image entry", () => {
  it("passes only the migration credential, never the one of the web", async () => {
    await import("../../scripts/migrate-production.mjs");
    expect(mocks.migrate).toHaveBeenCalledWith(
      {
        NODE_ENV: "production",
        DATABASE_MIGRATIONS_URL: "synthetic-env-secret",
      },
      expect.stringMatching(/\/migrations$/u),
    );
    expect(process.exitCode).toBeUndefined();
    expect(console.log).toHaveBeenCalledWith("Production migrations applied.");
  });
  it("sanitizes a failure", async () => {
    mocks.migrate.mockRejectedValue(new Error("synthetic-secret"));
    await import("../../scripts/migrate-production.mjs");
    expect(process.exitCode).toBe(1);
    expect(console.error).toHaveBeenCalledOnce();
    expect(vi.mocked(console.error).mock.calls[0]![0]).not.toContain(
      "synthetic-secret",
    );
    expect(console.log).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  migrateProductionDatabase,
  migrateSyntheticDatabase,
} from "@/adapters/postgres/migrate";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  end: vi.fn(),
  pool: vi.fn(),
  migrate: vi.fn(),
  install: vi.fn(),
}));
vi.mock("pg", () => ({
  Pool: class {
    constructor(options: unknown) {
      mocks.pool(options);
    }
    query = mocks.query;
    end = mocks.end;
  },
}));
vi.mock("drizzle-orm/node-postgres", () => ({
  drizzle: vi.fn(() => "database"),
}));
vi.mock("drizzle-orm/node-postgres/migrator", () => ({
  migrate: mocks.migrate,
}));
vi.mock("@/adapters/jobs/installation", () => ({
  installJobQueue: mocks.install,
}));
const env = {
  NODE_ENV: "production",
  DATABASE_MIGRATIONS_URL:
    "postgres://vintilha_migrator:synthetic-secret@example.invalid/db",
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.query.mockResolvedValue({ rows: [{ safe: true }] });
});

describe("explicit production migrations", () => {
  it("uses only the dedicated connection, checks the role, migrates and installs queues", async () => {
    await migrateProductionDatabase(
      { ...env, DATABASE_URL: "ignored", DATABASE_ADMIN_URL: "ignored" },
      "migrations",
    );
    expect(mocks.pool).toHaveBeenCalledWith({
      connectionString: env.DATABASE_MIGRATIONS_URL,
      max: 1,
      connectionTimeoutMillis: 5000,
    });
    expect(mocks.query.mock.calls[0]![0]).toContain(
      "current_user = 'vintilha_migrator' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole",
    );
    expect(mocks.migrate).toHaveBeenCalledWith("database", {
      migrationsFolder: "migrations",
      migrationsSchema: "vintilha_migrations",
    });
    expect(mocks.install).toHaveBeenCalledOnce();
    expect(mocks.end).toHaveBeenCalledOnce();
  });
  it.each([
    {
      NODE_ENV: "production",
      DATABASE_URL: env.DATABASE_MIGRATIONS_URL,
      DATABASE_ADMIN_URL: env.DATABASE_MIGRATIONS_URL,
    },
    { ...env, DATABASE_MIGRATIONS_URL: "invalid-synthetic-secret" },
    { ...env, NODE_ENV: "development" },
  ])(
    "fails closed before connecting for missing/invalid config or wrong mode",
    async (config) => {
      await expect(
        migrateProductionDatabase(config, "migrations"),
      ).rejects.toThrow();
      expect(mocks.pool).not.toHaveBeenCalled();
    },
  );
  it("keeps the synthetic production guard", async () => {
    await expect(
      migrateSyntheticDatabase(
        { ...env, VINTILHA_SYNTHETIC_DATABASE: "true" },
        "migrations",
      ),
    ).rejects.toThrow("NODE_ENV");
    expect(mocks.pool).not.toHaveBeenCalled();
  });
  it("rejects an unsafe role before DDL", async () => {
    mocks.query.mockResolvedValue({ rows: [{ safe: false }] });
    await expect(migrateProductionDatabase(env, "migrations")).rejects.toThrow(
      "Database migration failed",
    );
    expect(mocks.migrate).not.toHaveBeenCalled();
    expect(mocks.install).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalledOnce();
  });
  it.each(["query", "migrate", "install"] as const)(
    "sanitizes %s failures and closes the pool",
    async (step) => {
      mocks[step].mockRejectedValue(new Error(env.DATABASE_MIGRATIONS_URL));
      await expect(
        migrateProductionDatabase(env, "migrations"),
      ).rejects.toThrow(
        /^Database migration failed; verify operational configuration and migration compatibility$/,
      );
      expect(mocks.end).toHaveBeenCalledOnce();
    },
  );
});

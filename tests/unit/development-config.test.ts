import { mkdtemp, readFile, rm, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  developmentPublicConfig,
  prepareDevelopmentConfig,
} from "@/bootstrap/development-config";

const directories: string[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});
async function directory() {
  const root = await mkdtemp(join(tmpdir(), "vintilha-dev-config-"));
  directories.push(root);
  return join(root, "private");
}
async function config() {
  return developmentPublicConfig(
    parseEnv(await readFile(".env.example", "utf8")),
  );
}

describe("persistent development configuration", () => {
  it("separates process credentials and preserves identity, keys and passwords on repeated setup", async () => {
    const target = await directory(),
      settings = await config();
    const publicEnv = Object.fromEntries(
      Object.entries(settings).map(([key, value]) => [key, String(value)]),
    );
    expect(
      developmentPublicConfig({
        ...publicEnv,
        WEB_BIND_ADDRESS: "[::1]",
      }).WEB_BIND_ADDRESS,
    ).toBe("[::1]");
    expect(
      developmentPublicConfig({
        ...publicEnv,
        WEB_BIND_ADDRESS: "0.0.0.0",
      }).WEB_BIND_ADDRESS,
    ).toBe("0.0.0.0");
    expect(
      (await prepareDevelopmentConfig(target, settings, false)).created,
    ).toBe(true);
    const first = await readFile(join(target, "web.env")),
      kek = await readFile(join(target, "kek.bin")),
      index = await readFile(join(target, "identity-index.bin"));
    const web = parseEnv(first.toString()),
      operation = parseEnv(
        await readFile(join(target, "database-bootstrap.env"), "utf8"),
      ),
      migration = parseEnv(
        await readFile(join(target, "migrations.env"), "utf8"),
      );
    expect(
      "DATABASE_ADMIN_URL" in web || "DATABASE_MIGRATIONS_URL" in web,
    ).toBe(false);
    expect(new URL(web.DATABASE_URL!).username).toBe("vintilha_web");
    const garage = parseEnv(await readFile(join(target, "garage.env"), "utf8"));
    expect(garage).toEqual({
      GARAGE_DEFAULT_ACCESS_KEY: web.OBJECT_STORAGE_ACCESS_KEY_ID,
      GARAGE_DEFAULT_SECRET_KEY: web.OBJECT_STORAGE_SECRET_ACCESS_KEY,
      GARAGE_DEFAULT_BUCKET: web.OBJECT_STORAGE_BUCKET,
      GARAGE_RPC_SECRET: expect.stringMatching(/^[a-f0-9]{64}$/u),
    });
    const worker = parseEnv(await readFile(join(target, "worker.env"), "utf8"));
    expect(new URL(worker.DATABASE_WORKER_URL!).username).toBe(
      "vintilha_worker",
    );
    expect(worker.AUTH_SECRET).toBeUndefined();
    expect(worker.DATABASE_ADMIN_URL).toBeUndefined();
    expect(worker.DATABASE_MIGRATIONS_URL).toBeUndefined();
    const workerBefore = await readFile(join(target, "worker.env"));
    expect(new URL(operation.DATABASE_ADMIN_URL!).username).toBe("postgres");
    expect(new URL(migration.DATABASE_MIGRATIONS_URL!).username).toBe(
      "vintilha_migrator",
    );
    expect(
      "DATABASE_ADMIN_URL" in migration || "DATABASE_URL" in migration,
    ).toBe(false);
    expect(kek.length === 32 && index.length === 32 && !kek.equals(index)).toBe(
      true,
    );
    expect(
      (await prepareDevelopmentConfig(target, settings, true)).created,
    ).toBe(false);
    expect((await readFile(join(target, "web.env"))).equals(first)).toBe(true);
    expect((await readFile(join(target, "kek.bin"))).equals(kek)).toBe(true);
    expect(
      (await readFile(join(target, "worker.env"))).equals(workerBefore),
    ).toBe(true);
  });
  it("upgrades a legacy bundle without replacing secrets or keys", async () => {
    const target = await directory(),
      settings = await config();
    await prepareDevelopmentConfig(target, settings, false);
    const expected = await readFile(join(target, "worker.env"));
    const key = await readFile(join(target, "kek.bin"));
    const web = await readFile(join(target, "web.env"));
    await rm(join(target, "worker.env"));
    await prepareDevelopmentConfig(target, settings, true);
    expect(await readFile(join(target, "worker.env"))).toEqual(expected);
    expect(await readFile(join(target, "kek.bin"))).toEqual(key);
    expect(await readFile(join(target, "web.env"))).toEqual(web);
    await chmod(join(target, "worker.env"), 0o644);
    await expect(
      prepareDevelopmentConfig(target, settings, true),
    ).rejects.toThrow("privately owned");
  });
  it("does not replace a partial bundle or generate new keys for pre-existing volumes", async () => {
    const target = await directory(),
      settings = await config();
    await expect(
      prepareDevelopmentConfig(target, settings, true),
    ).rejects.toThrow("Persistent volumes");
    await prepareDevelopmentConfig(target, settings, false);
    const key = await readFile(join(target, "kek.bin"));
    await rm(join(target, "identity-index.bin"));
    await expect(
      prepareDevelopmentConfig(target, settings, true),
    ).rejects.toThrow("restore");
    expect((await readFile(join(target, "kek.bin"))).equals(key)).toBe(true);
  });
  it("refuses unsafe file permissions and production mode", async () => {
    const target = await directory(),
      settings = await config();
    await prepareDevelopmentConfig(target, settings, false);
    await chmod(join(target, "web.env"), 0o644);
    await expect(
      prepareDevelopmentConfig(target, settings, true),
    ).rejects.toThrow("privately owned");
    vi.stubEnv("NODE_ENV", "production");
    await expect(
      prepareDevelopmentConfig(await directory(), settings, false),
    ).rejects.toThrow("production");
  });
});

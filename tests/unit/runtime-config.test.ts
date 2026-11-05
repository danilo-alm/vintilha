import { describe, expect, it } from "vitest";
import {
  assertRuntimeIsolation,
  databaseConfiguration,
  keyProviderConfiguration,
} from "@/bootstrap/runtime-config";

const database = "postgresql://synthetic:invented@localhost:5432/synthetic";
describe("process configuration boundaries", () => {
  it("requires a dedicated explicit connection for each privileged process", () => {
    for (const kind of ["migrations", "maintenance"] as const) {
      expect(() =>
        databaseConfiguration(kind, { DATABASE_URL: database }),
      ).toThrow();
    }
    expect(
      databaseConfiguration("migrations", { DATABASE_MIGRATIONS_URL: database })
        .source,
    ).toBe("DATABASE_MIGRATIONS_URL");
    expect(
      databaseConfiguration("maintenance", { DATABASE_ADMIN_URL: database })
        .source,
    ).toBe("DATABASE_ADMIN_URL");
  });
  it("refuses operational credentials in web and worker even with a normal URL", () => {
    for (const kind of ["web", "worker"] as const) {
      for (const name of ["DATABASE_ADMIN_URL", "DATABASE_MIGRATIONS_URL"]) {
        expect(() =>
          databaseConfiguration(kind, {
            DATABASE_URL: database,
            [name]: database,
          }),
        ).toThrow(name);
      }
    }
    expect(() =>
      assertRuntimeIsolation({
        DATABASE_ADMIN_URL: "",
        DATABASE_MIGRATIONS_URL: "",
      }),
    ).not.toThrow();
  });
  it("uses only the documented restricted worker fallback", () => {
    expect(
      databaseConfiguration("worker", { DATABASE_URL: database }).source,
    ).toBe("DATABASE_URL");
    expect(
      databaseConfiguration("worker", {
        DATABASE_URL: database,
        DATABASE_WORKER_URL: database,
      }).source,
    ).toBe("DATABASE_WORKER_URL");
    expect(() =>
      databaseConfiguration("worker", {
        DATABASE_WORKER_URL: "invalid",
        DATABASE_URL: database,
      }),
    ).toThrow("DATABASE_WORKER_URL");
  });
  it("sanitizes malformed secrets and rejects example placeholders", () => {
    for (const value of [
      "secret-sensitive-value",
      "https://private:secret@example.test/db",
      "postgresql://<user>:<password>@localhost/db",
    ]) {
      try {
        databaseConfiguration("web", { DATABASE_URL: value });
        expect.fail("must reject invalid connection");
      } catch (error) {
        expect(String(error)).toBe(
          "ConfigurationFailure: Invalid configuration: DATABASE_URL",
        );
        expect(error).not.toHaveProperty("cause");
      }
    }
  });
  it("never allows a local or missing provider in production or falls back when KMS is invalid", () => {
    for (const provider of [undefined, "local", "other"]) {
      expect(() =>
        keyProviderConfiguration({
          NODE_ENV: "production",
          ENCRYPTION_KEY_PROVIDER: provider,
          LOCAL_KEK_PATH: "/synthetic/key",
        }),
      ).toThrow("ENCRYPTION_KEY_PROVIDER");
    }
    expect(() =>
      keyProviderConfiguration({
        ENCRYPTION_KEY_PROVIDER: "gcp-kms",
        LOCAL_KEK_PATH: "/synthetic/key",
      }),
    ).toThrow("GCP_KMS_KEY_NAME");
    expect(
      keyProviderConfiguration({
        NODE_ENV: "production",
        ENCRYPTION_KEY_PROVIDER: "gcp-kms",
        GCP_KMS_KEY_NAME:
          "projects/synthetic/locations/global/keyRings/synthetic/cryptoKeys/synthetic",
      }).provider,
    ).toBe("gcp-kms");
    expect(() =>
      keyProviderConfiguration({
        ENCRYPTION_KEY_PROVIDER: "local",
        LOCAL_KEK_PATH: "relative",
      }),
    ).toThrow("LOCAL_KEK_PATH");
  });
});

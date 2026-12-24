import { describe, expect, it } from "vitest";
import {
  assertRuntimeIsolation,
  databaseConfiguration,
  keyProviderConfiguration,
  marketCacheUrl,
  marketDataConfiguration,
  marketTickerCatalogConfiguration,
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
  it("accepts a key file in production, and never falls back from a missing provider or invalid KMS", () => {
    for (const provider of [undefined, "other"]) {
      expect(() =>
        keyProviderConfiguration({
          NODE_ENV: "production",
          ENCRYPTION_KEY_PROVIDER: provider,
          LOCAL_KEK_PATH: "/synthetic/key",
        }),
      ).toThrow("ENCRYPTION_KEY_PROVIDER");
    }
    expect(
      keyProviderConfiguration({
        NODE_ENV: "production",
        ENCRYPTION_KEY_PROVIDER: "local",
        LOCAL_KEK_PATH: "/synthetic/key",
      }),
    ).toEqual({ provider: "local", path: "/synthetic/key" });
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

describe("market data configuration", () => {
  const token = "synthetic-brapi-token-0001";
  it("is off without a provider or while the documented token is still empty", () => {
    expect(marketDataConfiguration({})).toEqual({ provider: "none" });
    expect(marketDataConfiguration({ MARKET_DATA_PROVIDER: "brapi" })).toEqual({
      provider: "none",
    });
  });
  it("applies the free plan's defaults", () => {
    expect(
      marketDataConfiguration({
        MARKET_DATA_PROVIDER: "brapi",
        BRAPI_API_TOKEN: token,
      }),
    ).toEqual({
      provider: "brapi",
      token,
      baseUrl: "https://brapi.dev",
      historyRange: "3mo",
      concurrency: 1,
      quoteSeconds: 1800,
    });
  });
  it("names the invalid variables without ever throwing or echoing values", () => {
    const result = marketDataConfiguration({
      MARKET_DATA_PROVIDER: "brapi",
      BRAPI_API_TOKEN: "has space inside",
      BRAPI_API_BASE_URL: "http://brapi.dev",
      BRAPI_HISTORY_RANGE: "1d",
      BRAPI_MAX_CONCURRENCY: "0",
      MARKET_QUOTE_TTL_SECONDS: "60",
    });
    expect(result).toEqual({
      provider: "invalid",
      variables: [
        "BRAPI_API_TOKEN",
        "BRAPI_API_BASE_URL",
        "BRAPI_HISTORY_RANGE",
        "BRAPI_MAX_CONCURRENCY",
        "MARKET_QUOTE_TTL_SECONDS",
      ],
    });
    expect(JSON.stringify(result)).not.toContain("space");
    expect(marketDataConfiguration({ MARKET_DATA_PROVIDER: "other" })).toEqual({
      provider: "invalid",
      variables: ["MARKET_DATA_PROVIDER"],
    });
  });
  it("accepts a loopback test double over HTTP and nothing else", () => {
    for (const [value, ok] of [
      ["http://127.0.0.1:4010", true],
      ["https://brapi.example.invalid/", true],
      ["http://brapi.example.invalid", false],
      ["https://user:pass@brapi.dev", false],
      ["https://brapi.dev/?token=x", false],
    ] as const)
      expect(
        marketDataConfiguration({
          MARKET_DATA_PROVIDER: "brapi",
          BRAPI_API_TOKEN: token,
          BRAPI_API_BASE_URL: value,
        }).provider,
      ).toBe(ok ? "brapi" : "invalid");
  });
  it("uses Redis only with a redis address", () => {
    expect(marketCacheUrl({})).toEqual({ url: null });
    expect(marketCacheUrl({ REDIS_URL: "redis://redis:6379/0" })).toEqual({
      url: "redis://redis:6379/0",
    });
    expect(marketCacheUrl({ REDIS_URL: "http://redis:6379" })).toEqual({
      url: null,
      invalid: true,
    });
  });
});

describe("market ticker catalog configuration", () => {
  it("keeps catalog refresh disabled unless explicitly enabled for the worker", () => {
    expect(marketTickerCatalogConfiguration({})).toEqual({ enabled: false });
    expect(
      marketTickerCatalogConfiguration({
        MARKET_CATALOG_SYNC_ENABLED: "false",
      }),
    ).toEqual({ enabled: false });
  });
  it("uses brapi's public endpoint without a token and allows loopback tests", () => {
    expect(
      marketTickerCatalogConfiguration({ MARKET_CATALOG_SYNC_ENABLED: "true" }),
    ).toEqual({ enabled: true, baseUrl: "https://brapi.dev" });
    expect(
      marketTickerCatalogConfiguration({
        MARKET_CATALOG_SYNC_ENABLED: "true",
        MARKET_CATALOG_BASE_URL: "http://127.0.0.1:4010/",
      }),
    ).toEqual({ enabled: true, baseUrl: "http://127.0.0.1:4010" });
  });
  it("rejects non-HTTPS upstreams and sanitized configuration failures", () => {
    expect(() =>
      marketTickerCatalogConfiguration({
        MARKET_CATALOG_SYNC_ENABLED: "true",
        MARKET_CATALOG_BASE_URL: "http://brapi.dev",
      }),
    ).toThrow("MARKET_CATALOG_BASE_URL");
  });
});

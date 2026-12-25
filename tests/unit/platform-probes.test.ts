import { describe, expect, it, vi } from "vitest";
import {
  configurationOf,
  ConnectorProbe,
  DatabaseProbe,
  KeyProviderProbe,
  ObjectStorageProbe,
} from "@/adapters/platform/probes";
import { JobQueueProbe } from "@/adapters/jobs/probe";
import { unavailableConnectors } from "@/adapters/connectors/unavailable";
import type { Pool } from "pg";

const secret = "postgres://web:synthetic-secret@db.synthetic.invalid/app";
const poolThat = (query: () => Promise<unknown>) =>
  ({ query }) as unknown as Pool;

describe("configuration reading", () => {
  it("reports names and presence, and never a value", () => {
    const seen = configurationOf(
      {
        POLP_SANDBOX_CLIENT_ID: "synthetic-value",
        POLP_SANDBOX_CLIENT_SECRET: "   ",
      },
      ["POLP_SANDBOX_CLIENT_ID", "POLP_SANDBOX_CLIENT_SECRET", "ABSENT"],
    );
    expect(seen).toEqual([
      { name: "POLP_SANDBOX_CLIENT_ID", present: true },
      { name: "POLP_SANDBOX_CLIENT_SECRET", present: false },
      { name: "ABSENT", present: false },
    ]);
    expect(JSON.stringify(seen)).not.toContain("synthetic-value");
  });
});

describe("database probe", () => {
  it("reads the server version and measures the round trip", async () => {
    const result = await new DatabaseProbe(
      poolThat(async () => ({ rows: [{ version: "18.6 (Debian)" }] })),
      { DATABASE_URL: secret },
    ).check();
    expect(result).toMatchObject({
      id: "database",
      state: "operational",
      provider: "PostgreSQL 18.6",
      failure: null,
      configuration: [{ name: "DATABASE_URL", present: true }],
    });
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
  });
  it.each([
    [{ code: "ECONNREFUSED" }, "unreachable"],
    [{ code: "28P01" }, "denied"],
    [new Error(`failed for ${secret}`), "failed"],
  ])("keeps only the kind of a failure (%#)", async (error, failure) => {
    const result = await new DatabaseProbe(
      poolThat(() => Promise.reject(error)),
      {},
    ).check();
    expect(result).toMatchObject({
      state: "unavailable",
      latencyMs: null,
      failure,
    });
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
  });
  it("gives up on a service that does not answer", async () => {
    vi.useFakeTimers();
    try {
      const pending = new DatabaseProbe(
        poolThat(() => new Promise(() => undefined)),
        {},
      ).check();
      await vi.advanceTimersByTimeAsync(3000);
      await expect(pending).resolves.toMatchObject({
        state: "unavailable",
        failure: "timeout",
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("object storage probe", () => {
  it("says it is not configured when there is no adapter", async () => {
    await expect(
      new ObjectStorageProbe(null, {}).check(),
    ).resolves.toMatchObject({
      id: "object-storage",
      state: "notConfigured",
      latencyMs: null,
    });
  });
  it("reports a healthy bucket and a refused one", async () => {
    await expect(
      new ObjectStorageProbe({ reachable: async () => undefined }, {}).check(),
    ).resolves.toMatchObject({ state: "operational", failure: null });
    await expect(
      new ObjectStorageProbe(
        {
          reachable: () =>
            Promise.reject({ $metadata: { httpStatusCode: 403 } }),
        },
        {},
      ).check(),
    ).resolves.toMatchObject({ state: "unavailable", failure: "denied" });
  });
});

describe("key provider probe", () => {
  const installation = "00000000-0000-4000-8000-000000000001";
  it("needs a full round trip, not just a configuration", async () => {
    const healthy = {
      seal: async () => "envelope",
      open: async () => new Uint8Array(Buffer.from("health-probe")),
    };
    await expect(
      new KeyProviderProbe(healthy, "local", installation, {
        LOCAL_KEK_PATH: "/run/secrets/kek",
      }).check(),
    ).resolves.toMatchObject({
      state: "operational",
      provider: "Local KEK",
    });
    await expect(
      new KeyProviderProbe(
        { ...healthy, open: async () => new Uint8Array(Buffer.from("other")) },
        "gcp-kms",
        installation,
        {},
      ).check(),
    ).resolves.toMatchObject({
      state: "unavailable",
      provider: "Google Cloud KMS",
    });
  });
  it("shows the variable's name but not the key's location", async () => {
    const result = await new KeyProviderProbe(
      { seal: async () => "e", open: async () => new Uint8Array() },
      "local",
      installation,
      { LOCAL_KEK_PATH: "/run/secrets/kek" },
    ).check();
    expect(JSON.stringify(result)).not.toContain("/run/secrets");
  });
});

describe("connector and queue probes", () => {
  it("reports the selected adapter status and server configuration without revealing credentials", async () => {
    const result = await new ConnectorProbe(unavailableConnectors.openFinance, {
      OPEN_FINANCE_PROVIDER: "polp",
      POLP_MODE: "sandbox",
      POLP_SANDBOX_CLIENT_ID: "synthetic-id",
      POLP_SANDBOX_CLIENT_SECRET: "synthetic-secret",
    }).check();
    expect(result).toMatchObject({
      id: "open-finance",
      group: "external",
      provider: "Polp / Celcoin v2",
      state: "notImplemented",
      configuration: [
        { name: "OPEN_FINANCE_PROVIDER", present: true },
        { name: "POLP_MODE", present: true },
        { name: "POLP_SANDBOX_CLIENT_ID", present: true },
        { name: "POLP_SANDBOX_CLIENT_SECRET", present: true },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
    const production = await new ConnectorProbe(
      unavailableConnectors.openFinance,
      {
        OPEN_FINANCE_PROVIDER: "polp",
        POLP_MODE: "production",
        POLP_PRODUCTION_CLIENT_ID: "synthetic-id",
      },
    ).check();
    expect(production.configuration).toEqual([
      { name: "OPEN_FINANCE_PROVIDER", present: true },
      { name: "POLP_MODE", present: true },
      { name: "POLP_PRODUCTION_CLIENT_ID", present: true },
      { name: "POLP_PRODUCTION_CLIENT_SECRET", present: false },
    ]);
  });
  it.each([
    [{ available: true } as const, "operational", null],
    [
      { available: false, reason: "not-configured" } as const,
      "notConfigured",
      null,
    ],
    [
      { available: false, reason: "provider-error" } as const,
      "unavailable",
      "failed",
    ],
  ])("maps the port's answer %j", async (status, state, failure) => {
    const probe = new ConnectorProbe(
      { id: "market-data", status: async () => status },
      {},
    );
    await expect(probe.check()).resolves.toMatchObject({ state, failure });
  });
  it("treats a connector that throws as unavailable", async () => {
    const probe = new ConnectorProbe(
      {
        id: "market-data",
        status: () => Promise.reject(new Error("synthetic")),
      },
      {},
    );
    await expect(probe.check()).resolves.toMatchObject({
      state: "unavailable",
      failure: "failed",
      provider: "brapi",
    });
  });
  it("does not report a worker as healthy without active execution", async () => {
    await expect(
      new JobQueueProbe(
        poolThat(async () => ({ rows: [{ healthy: false }] })),
      ).check(),
    ).resolves.toMatchObject({
      id: "job-queue",
      state: "unavailable",
      provider: "pg-boss",
    });
  });
});

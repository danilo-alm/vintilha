import { describe, expect, it } from "vitest";
import { MemoryLimitStore, RedisLimitStore } from "@/adapters/limits/stores";
import { composeLimits } from "@/bootstrap/limits";
import {
  clientAddress,
  requestLimitsEnabled,
} from "@/bootstrap/runtime-config";
import {
  CountedLimits,
  limitRules,
  requestLimit,
  type LimitStore,
} from "@/modules/limits/limits";

const refused = (retryAfter: number) =>
  expect.objectContaining({ code: "rateLimited", retryAfter });

describe("counted limits", () => {
  it("accepts up to the rule, refuses the next and says how long to wait", async () => {
    let now = 1_000;
    const limits = new CountedLimits(new MemoryLimitStore(() => now), (s) => s);
    for (let i = 0; i < limitRules.heavy.max; i += 1)
      await limits.take("heavy", "a");
    now += 20_000;
    await expect(limits.take("heavy", "a")).rejects.toEqual(refused(40));
    // Another person, and another kind of request, have their own count.
    await limits.take("heavy", "b");
    await limits.take("read", "a");
    now += 40_000;
    await limits.take("heavy", "a");
  });
  it("forgets the count when cleared", async () => {
    const limits = new CountedLimits(new MemoryLimitStore(), (s) => s);
    for (let i = 0; i < limitRules.attempt.max; i += 1)
      await limits.take("attempt", "a");
    await limits.clear("attempt", "a");
    await limits.take("attempt", "a");
  });
  it("never hands the store a readable subject", async () => {
    const keys: string[] = [];
    const store: LimitStore = {
      hit: async (key) => (keys.push(key), { count: 1, resetSeconds: 1 }),
      clear: async () => {},
    };
    await new CountedLimits(store, () => "digest").take(
      "attempt",
      "email:pessoa@synthetic.invalid",
    );
    expect(keys).toEqual(["limit:attempt:digest"]);
  });
  it("drops the oldest key instead of growing without end", async () => {
    const store = new MemoryLimitStore(() => 0, 2);
    await store.hit("a", 60);
    await store.hit("b", 60);
    await store.hit("c", 60);
    expect((await store.hit("c", 60)).count).toBe(2);
    expect((await store.hit("a", 60)).count).toBe(1);
  });
  it("keeps counting in the process while Redis is out", async () => {
    const store = new RedisLimitStore(
      "redis://127.0.0.1:9/0",
      new MemoryLimitStore(),
      200,
    );
    await store.hit("a", 60);
    expect((await store.hit("a", 60)).count).toBe(2);
    await store.close();
  });
});

describe("which rule a request uses", () => {
  const rule = (method: string, path: string) =>
    requestLimit({ method, url: `http://vintilha.test${path}` });
  it.each([
    ["GET", "/api/accounts", "read"],
    ["POST", "/api/ledger/entries", "write"],
    ["DELETE", "/api/attachments/1", "write"],
    ["GET", "/api/attachments/1", "heavy"],
    ["GET", "/api/export/full", "heavy"],
    ["GET", "/api/reports/versions/1/pdf", "heavy"],
    // Polled while a file is prepared.
    ["GET", "/api/reports/versions/1/pdf/status", "read"],
    ["POST", "/api/imports/preview", "heavy"],
    ["POST", "/api/open-finance/1/sync", "heavy"],
    ["POST", "/api/access/change-password", "attempt"],
  ])("%s %s → %s", (method, path, expected) => {
    expect(rule(method, path)).toBe(expected);
  });
});

describe("when limits apply", () => {
  const homologation = {
    NODE_ENV: "production",
    VINTILHA_HOMOLOGATION: "true",
    VINTILHA_SYNTHETIC_DATABASE: "true",
  };
  it("is off in development unless asked for", () => {
    expect(requestLimitsEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(
      requestLimitsEnabled({ NODE_ENV: "development", REQUEST_LIMITS: "on" }),
    ).toBe(true);
  });
  it("cannot be turned off in real production", () => {
    expect(
      requestLimitsEnabled({ NODE_ENV: "production", REQUEST_LIMITS: "off" }),
    ).toBe(true);
    expect(requestLimitsEnabled(homologation)).toBe(true);
    expect(
      requestLimitsEnabled({ ...homologation, REQUEST_LIMITS: "off" }),
    ).toBe(false);
  });
  it("counts in memory without Redis", async () => {
    const limits = composeLimits("s".repeat(32), { NODE_ENV: "production" });
    for (let i = 0; i < limitRules.attempt.max; i += 1)
      await limits.take("attempt", "a");
    await expect(limits.take("attempt", "a")).rejects.toMatchObject({
      code: "rateLimited",
    });
  });
});

describe("the caller's address", () => {
  const request = new Request("http://vintilha.test", {
    headers: { "x-forwarded-for": "203.0.113.9, 198.51.100.7" },
  });
  it("is unknown unless the proxy's header is configured", () => {
    expect(clientAddress(request, {})).toBeNull();
  });
  it("is the value the proxy added, never the one the client sent", () => {
    expect(
      clientAddress(request, { CLIENT_ADDRESS_HEADER: "x-forwarded-for" }),
    ).toBe("198.51.100.7");
  });
});

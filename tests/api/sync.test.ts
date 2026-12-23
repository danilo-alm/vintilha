import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));

import { noLimits } from "@/modules/limits/limits";
import { GET as snapshot } from "@/app/api/sync/snapshot/route";
import { GET as changes } from "@/app/api/sync/changes/route";
import { POST as createAccount } from "@/app/api/accounts/route";
import { reportCommit } from "@/adapters/postgres/committed-changes";
import { ApplicationFailure } from "@/modules/access/application/access";

const origin = "http://vintilha.test";
const cookie = "synthetic-session=abc";
const entityId = "22222222-2222-4222-8222-222222222222";
const account = { id: entityId, version: 1, nickname: "Conta sintética" };

const get = (path: string) =>
  new Request(`${origin}${path}`, { headers: { cookie } });
const write = () =>
  new Request(`${origin}/api/accounts`, {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
    body: JSON.stringify({ nickname: "Conta sintética" }),
  });

function app(overrides: { accounts?: object; sync?: object } = {}) {
  const sync = {
    snapshot: vi.fn(async () => ({ cursor: 4, collections: {} })),
    changes: vi.fn(async () => ({ cursor: 4, hasMore: false, changes: [] })),
    written: vi.fn(async (_: unknown, committed: { cursor: number }) => ({
      cursor: committed.cursor,
      changes: [
        {
          collection: "accounts.accounts",
          id: entityId,
          version: 1,
          op: "upsert",
          entity: account,
        },
      ],
    })),
    ...overrides.sync,
  };
  const accounts = {
    create: vi.fn(async () => {
      reportCommit(
        [
          {
            collection: "accounts.accounts",
            id: entityId,
            version: 1,
            op: "upsert",
          },
        ],
        5,
      );
      return account;
    }),
    ...overrides.accounts,
  };
  const value = {
    limits: noLimits,
    access: { authorize: vi.fn(async () => ({ tenantId: entityId })) },
    accounts,
    sync,
  };
  compose.mockResolvedValue(value);
  return value;
}

beforeAll(() => {
  vi.stubEnv("APP_URL", origin);
});
beforeEach(() => {
  compose.mockReset();
});

describe("sync read routes", () => {
  it("passes the requested collections to the snapshot, privately", async () => {
    const { sync } = app();
    const response = await snapshot(
      get("/api/sync/snapshot?collections=ledger.entries,cards.cards"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ cursor: 4, collections: {} });
    expect(sync.snapshot).toHaveBeenCalledWith(cookie, {
      collections: "ledger.entries,cards.cards",
    });
  });

  it("passes the cursor and page size to the feed", async () => {
    const { sync } = app();
    const response = await changes(get("/api/sync/changes?since=12&limit=50"));
    expect(response.status).toBe(200);
    expect(sync.changes).toHaveBeenCalledWith(cookie, {
      since: "12",
      limit: "50",
    });
  });

  it("answers a cursor outside the log with a reset", async () => {
    app({ sync: { changes: vi.fn(async () => ({ reset: true })) } });
    const response = await changes(get("/api/sync/changes?since=99"));
    expect(await response.json()).toEqual({ reset: true });
  });

  it("maps an invalid request to 400 without details", async () => {
    app({
      sync: {
        snapshot: vi.fn(async () => {
          throw new ApplicationFailure("invalid");
        }),
      },
    });
    const response = await snapshot(get("/api/sync/snapshot?collections=x"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid" });
  });
});

describe("the sync field of confirmed writes", () => {
  it("adds the changed entities and the cursor to the write's answer", async () => {
    const { sync } = app();
    const response = await createAccount(write());
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      account,
      sync: {
        cursor: 5,
        changes: [
          {
            collection: "accounts.accounts",
            id: entityId,
            version: 1,
            op: "upsert",
            entity: account,
          },
        ],
      },
    });
    expect(sync.written).toHaveBeenCalledWith(cookie, {
      cursor: 5,
      changes: [
        {
          collection: "accounts.accounts",
          id: entityId,
          version: 1,
          op: "upsert",
        },
      ],
    });
  });

  it("leaves the answer unchanged when nothing was committed", async () => {
    const { sync } = app({ accounts: { create: vi.fn(async () => account) } });
    const response = await createAccount(write());
    expect(await response.json()).toEqual({ account });
    expect(sync.written).not.toHaveBeenCalled();
  });

  it("keeps the write's answer when reading the entities fails", async () => {
    app({
      sync: {
        written: vi.fn(async () => {
          throw new Error("Persistence unavailable");
        }),
      },
    });
    const response = await createAccount(write());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ account });
  });

  it("never adds sync to a refused write", async () => {
    const { sync } = app({
      accounts: {
        create: vi.fn(async () => {
          throw new ApplicationFailure("conflict");
        }),
      },
    });
    const response = await createAccount(write());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "conflict" });
    expect(sync.written).not.toHaveBeenCalled();
  });

  it("answers a conflict with the entity as it is now", async () => {
    const current = vi.fn(async () => ({ ...account, version: 3 }));
    app({
      accounts: {
        create: vi.fn(async () => {
          throw new ApplicationFailure("conflict", {
            collection: "accounts.accounts",
            id: entityId,
          });
        }),
      },
      sync: { current },
    });
    const response = await createAccount(write());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "conflict",
      current: { ...account, version: 3 },
    });
    expect(current).toHaveBeenCalledWith(cookie, {
      collection: "accounts.accounts",
      id: entityId,
    });
  });

  it("still answers the conflict when the current entity cannot be read", async () => {
    app({
      accounts: {
        create: vi.fn(async () => {
          throw new ApplicationFailure("conflict", {
            collection: "accounts.accounts",
            id: entityId,
          });
        }),
      },
      sync: {
        current: vi.fn(async () => {
          throw new ApplicationFailure("forbidden");
        }),
      },
    });
    const response = await createAccount(write());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "conflict", current: null });
  });

  it("refuses malformed client entity ids before reaching the use case", async () => {
    const { accounts } = app();
    const request = write();
    request.headers.set("x-entity-ids", "not-a-uuid");
    const response = await createAccount(request);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid" });
    expect(accounts.create).not.toHaveBeenCalled();
  });

  it("does not leak one request's changes into another", async () => {
    const { sync } = app();
    await createAccount(write());
    app({ accounts: { create: vi.fn(async () => account) } });
    const response = await createAccount(write());
    expect(await response.json()).toEqual({ account });
    expect(sync.written).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  ApplicationFailure,
  type AccountCapability,
} from "@/modules/access/application/access";
import { Sync, type SyncRepository } from "@/modules/sync/application/sync";
import { syncCollections } from "@/modules/sync/contracts/collections";
import {
  changesPageLimit,
  latestPerEntity,
} from "@/modules/sync/contracts/protocol";

const tenantId = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

function setup(refused: readonly AccountCapability[] = []) {
  const access = {
    authorize: vi.fn(
      async (_: string | undefined, capability: AccountCapability) => {
        if (refused.includes(capability))
          throw new ApplicationFailure("forbidden");
        return { tenantId, actorId: tenantId, capability };
      },
    ),
  };
  const repository = {
    snapshot: vi.fn<SyncRepository["snapshot"]>(async () => ({
      cursor: 7,
      collections: {},
    })),
    changes: vi.fn<SyncRepository["changes"]>(async () => ({
      cursor: 9,
      hasMore: false,
      changes: [],
    })),
    entities: vi.fn<SyncRepository["entities"]>(async () => []),
  } satisfies SyncRepository;
  return { sync: new Sync(access, repository), access, repository };
}

describe("entity sync use case", () => {
  it("snapshots the requested collections with the read capability of each module", async () => {
    const { sync, repository } = setup();
    await expect(
      sync.snapshot("session", {
        collections: "ledger.entries,cards.charges,ledger.labels",
      }),
    ).resolves.toEqual({ cursor: 7, collections: {} });
    const [grants, collections] = repository.snapshot.mock.calls[0]!;
    expect(collections).toEqual([
      "ledger.entries",
      "cards.charges",
      "ledger.labels",
    ]);
    expect(grants.map((grant) => grant.capability)).toEqual([
      "ledger:read",
      "cards:read",
    ]);
  });

  it.each([
    [{}],
    [{ collections: "" }],
    [{ collections: "ledger_entries" }],
    [{ collections: "ledger.entries,ledger.entries" }],
    [{ collections: "ledger.entries,constructor" }],
  ])("refuses an invalid snapshot request %j", async (input) => {
    const { sync, repository } = setup();
    await expect(sync.snapshot("session", input)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(repository.snapshot).not.toHaveBeenCalled();
  });

  it("refuses the whole snapshot when one collection is not readable", async () => {
    const { sync, repository } = setup(["cards:read"]);
    await expect(
      sync.snapshot("session", { collections: "ledger.entries,cards.cards" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(repository.snapshot).not.toHaveBeenCalled();
  });

  it("reads the feed only for the collections the person may read", async () => {
    const { sync, repository } = setup(["cards:read", "reports:read"]);
    await sync.changes("session", { since: "3" });
    const [grants, readable, since, limit] = repository.changes.mock.calls[0]!;
    expect(since).toBe(3);
    expect(limit).toBe(changesPageLimit.default);
    expect(readable.has("ledger.entries")).toBe(true);
    expect(readable.has("cards.charges")).toBe(false);
    expect(readable.has("reports.files")).toBe(false);
    expect(grants.map((grant) => grant.capability)).not.toContain("cards:read");
    expect(readable.size).toBe(
      Object.values(syncCollections).filter(
        ({ read }) => read !== "cards:read" && read !== "reports:read",
      ).length,
    );
  });

  it.each([
    [{}],
    [{ since: "-1" }],
    [{ since: "1.5" }],
    [{ since: "abc" }],
    [{ since: "0", limit: "0" }],
    [{ since: "0", limit: String(changesPageLimit.max + 1) }],
  ])("refuses an invalid feed request %j", async (input) => {
    const { sync, repository } = setup();
    await expect(sync.changes("session", input)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(repository.changes).not.toHaveBeenCalled();
  });

  it("never turns a missing session into an empty feed", async () => {
    const { sync, access, repository } = setup();
    access.authorize.mockRejectedValue(
      new ApplicationFailure("unauthenticated"),
    );
    await expect(sync.changes(undefined, { since: "0" })).rejects.toMatchObject(
      { code: "unauthenticated" },
    );
    expect(repository.changes).not.toHaveBeenCalled();
  });

  it("refuses the feed when no collection is readable", async () => {
    const { sync } = setup([
      ...new Set(Object.values(syncCollections).map(({ read }) => read)),
    ]);
    await expect(sync.changes("session", { since: "0" })).rejects.toMatchObject(
      { code: "forbidden" },
    );
  });

  it("returns the entities of a write with its cursor, readable collections only", async () => {
    const { sync, repository } = setup(["cards:read"]);
    const changes = [
      { collection: "ledger.entries", id: id(1), version: 2, op: "upsert" },
      { collection: "cards.charges", id: id(2), version: 1, op: "upsert" },
    ] as const;
    await expect(
      sync.written("session", { cursor: 12, changes: [...changes] }),
    ).resolves.toEqual({ cursor: 12, changes: [] });
    const [, readable, passed] = repository.entities.mock.calls[0]!;
    expect([...readable]).toEqual(["ledger.entries"]);
    expect(passed).toEqual(changes);
  });
});

describe("current entity of a conflict", () => {
  it("reads the subject with its module's read capability", async () => {
    const { sync, repository } = setup();
    repository.entities.mockResolvedValue([
      {
        collection: "cards.cards",
        id: id(1),
        version: 0,
        op: "upsert",
        entity: { id: id(1), version: 4 },
      },
    ]);
    await expect(
      sync.current("session", { collection: "cards.cards", id: id(1) }),
    ).resolves.toEqual({ id: id(1), version: 4 });
    const [grants, , changes] = repository.entities.mock.calls[0]!;
    expect(grants.map((grant) => grant.capability)).toEqual(["cards:read"]);
    expect(changes).toEqual([
      { collection: "cards.cards", id: id(1), version: 0, op: "upsert" },
    ]);
  });

  it("answers null when the entity is gone, and refuses without the capability", async () => {
    const { sync } = setup();
    await expect(
      sync.current("session", { collection: "cards.cards", id: id(1) }),
    ).resolves.toBeNull();
    await expect(
      setup(["cards:read"]).sync.current("session", {
        collection: "cards.cards",
        id: id(1),
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("latest change per entity", () => {
  it("keeps the last change of each entity in the order of those last changes", () => {
    expect(
      latestPerEntity([
        { collection: "ledger.entries", id: id(1), version: 1, op: "upsert" },
        { collection: "cards.cards", id: id(1), version: 1, op: "upsert" },
        { collection: "ledger.entries", id: id(2), version: 1, op: "upsert" },
        { collection: "ledger.entries", id: id(1), version: 3, op: "delete" },
      ]),
    ).toEqual([
      { collection: "cards.cards", id: id(1), version: 1, op: "upsert" },
      { collection: "ledger.entries", id: id(2), version: 1, op: "upsert" },
      { collection: "ledger.entries", id: id(1), version: 3, op: "delete" },
    ]);
  });
});

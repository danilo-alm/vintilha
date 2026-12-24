import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityStore, EntitySyncError } from "@/lib/entity-store";
import {
  advanceCursor,
  applyChanges,
  emptyEntityState,
  entitiesOf,
  hydrate,
} from "@/modules/sync/read-models/entity-state";

const entity = (id: string, version: number, amount = "0.00") => ({
  id,
  version,
  amount,
});
const upsert = (id: string, version: number, amount = "0.00") => ({
  collection: "ledger.entries" as const,
  id,
  version,
  op: "upsert" as const,
  entity: entity(id, version, amount),
});

describe("entity state", () => {
  const loaded = () =>
    hydrate(emptyEntityState(), {
      cursor: 10,
      collections: { "ledger.entries": [entity("a", 1, "1.00")] },
    });

  it("applies only newer versions, in any order and any number of times", () => {
    const changes = [upsert("a", 3, "3.00"), upsert("a", 2, "2.00")];
    const once = applyChanges(loaded(), changes);
    expect(entitiesOf(once, "ledger.entries")).toEqual([
      entity("a", 3, "3.00"),
    ]);
    expect(applyChanges(once, changes)).toBe(once);
    expect(
      entitiesOf(
        applyChanges(loaded(), [...changes].reverse()),
        "ledger.entries",
      ),
    ).toEqual([entity("a", 3, "3.00")]);
  });

  it("answers for many changes together what it answers one at a time", () => {
    // A fixed sequence, so a failure repeats.
    let seed = 7;
    const next = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    const changes = Array.from({ length: 400 }, () => {
      const id = "abcdefgh"[next(8)]!;
      const version = 1 + next(60);
      return next(4) === 0
        ? {
            collection: "ledger.entries" as const,
            id,
            version,
            op: "delete" as const,
          }
        : upsert(id, version, `${version}.00`);
    });
    const start = loaded();
    const frozen = structuredClone(start);
    const oneByOne = changes.reduce(
      (state, change) => applyChanges(state, [change]),
      start,
    );
    const together = applyChanges(start, changes);
    expect(together).toEqual(oneByOne);
    expect(together.revisions["ledger.entries"]).toBeGreaterThan(5);
    expect([...together.collections["ledger.entries"]!.keys()]).toEqual([
      ...oneByOne.collections["ledger.entries"]!.keys(),
    ]);
    // The copy a screen still holds never changes under it.
    expect(start).toEqual(frozen);
  });

  it("never brings back a removed entity with an older upsert", () => {
    const removed = applyChanges(loaded(), [
      { collection: "ledger.entries", id: "a", version: 2, op: "delete" },
    ]);
    expect(entitiesOf(removed, "ledger.entries")).toEqual([]);
    expect(applyChanges(removed, [upsert("a", 1, "9.99")])).toBe(removed);
  });

  it("skips collections not loaded and upserts without a body", () => {
    const state = loaded();
    expect(
      applyChanges(state, [
        {
          collection: "cards.cards",
          id: "c",
          version: 1,
          op: "upsert",
          entity: entity("c", 1),
        },
        { collection: "ledger.entries", id: "b", version: 1, op: "upsert" },
      ]),
    ).toBe(state);
  });

  it("counts revisions per collection and keeps the lowest cursor across snapshots", () => {
    const first = loaded();
    const changed = applyChanges(first, [upsert("a", 2)]);
    expect(changed.revisions["ledger.entries"]).toBe(
      (first.revisions["ledger.entries"] ?? 0) + 1,
    );
    const later = hydrate(changed, {
      cursor: 15,
      collections: { "cards.cards": [] },
    });
    expect(later.cursor).toBe(10);
    expect(advanceCursor(later, 12).cursor).toBe(12);
    expect(advanceCursor(later, 9).cursor).toBe(10);
  });
});

describe("entity store", () => {
  afterEach(() => vi.unstubAllGlobals());
  const respond = (...bodies: unknown[]) => {
    const fetch = vi.fn();
    for (const body of bodies)
      fetch.mockResolvedValueOnce(
        new Response(JSON.stringify(body), {
          status: (body as { status?: number }).status ?? 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("loads missing collections once and catches up through the feed", async () => {
    const fetch = respond(
      { cursor: 4, collections: { "ledger.entries": [entity("a", 1)] } },
      {
        cursor: 5,
        hasMore: false,
        changes: [upsert("a", 2, "2.00")],
      },
    );
    const store = new EntityStore();
    await Promise.all([
      store.ensure(["ledger.entries"]),
      store.ensure(["ledger.entries"]),
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toBe(
      "/api/sync/snapshot?collections=ledger.entries",
    );
    await store.catchUp();
    expect(fetch.mock.calls[1]![0]).toBe("/api/sync/changes?since=4");
    expect(store.getState().cursor).toBe(5);
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("a", 2, "2.00"),
    ]);
  });

  it("applies a write answer at once and reloads everything after a reset", async () => {
    const fetch = respond(
      { cursor: 4, collections: { "ledger.entries": [entity("a", 1)] } },
      { reset: true },
      { cursor: 20, collections: { "ledger.entries": [entity("b", 1)] } },
    );
    const store = new EntityStore();
    await store.ensure(["ledger.entries"]);
    const listener = vi.fn();
    store.subscribe(listener);
    store.applyWrite({ cursor: 9, changes: [upsert("a", 2, "5.00")] });
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("a", 2, "5.00"),
    ]);
    expect(listener).toHaveBeenCalled();
    await store.catchUp();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("b", 1),
    ]);
    expect(store.getState().cursor).toBe(20);
  });

  it("reads through the reader it was given, for the snapshot and the feed", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const paths: string[] = [];
    const answers: unknown[] = [
      { cursor: 1, collections: { "ledger.entries": [entity("a", 1)] } },
      { cursor: 2, hasMore: false, changes: [upsert("a", 2, "2.00")] },
    ];
    const store = new EntityStore(undefined, async <T>(path: string) => {
      paths.push(path);
      return answers.shift() as T;
    });
    await store.ensure(["ledger.entries"]);
    await store.catchUp();
    expect(paths).toEqual([
      "/api/sync/snapshot?collections=ledger.entries",
      "/api/sync/changes?since=1",
    ]);
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("a", 2, "2.00"),
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports a session failure and keeps nothing after being cleared", async () => {
    respond({ status: 401, error: "unauthenticated" });
    const failure = vi.fn();
    const store = new EntityStore(failure);
    await expect(store.ensure(["ledger.entries"])).rejects.toBeInstanceOf(
      EntitySyncError,
    );
    expect(failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, code: "unauthenticated" }),
    );
    store.clear();
    expect(store.getState()).toEqual(emptyEntityState());
  });

  it("reads every page of the feed before stopping", async () => {
    const fetch = respond(
      { cursor: 4, collections: { "ledger.entries": [entity("a", 1)] } },
      { cursor: 5, hasMore: true, changes: [upsert("a", 2, "2.00")] },
      { cursor: 6, hasMore: false, changes: [upsert("a", 3, "3.00")] },
    );
    const store = new EntityStore();
    await store.ensure(["ledger.entries"]);
    store.applyWrite(undefined);
    expect(store.getState().cursor).toBe(4);
    await store.catchUp();
    expect(fetch.mock.calls[2]![0]).toBe("/api/sync/changes?since=5");
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("a", 3, "3.00"),
    ]);
  });

  it("reports a failure without a readable body, but not a lost connection", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("not json", { status: 500 }))
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetch);
    const failure = vi.fn();
    const store = new EntityStore(failure);
    await expect(store.ensure(["ledger.entries"])).rejects.toBeInstanceOf(
      EntitySyncError,
    );
    expect(failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 500, code: null }),
    );
    await expect(store.ensure(["ledger.entries"])).rejects.toBeInstanceOf(
      TypeError,
    );
    expect(failure).toHaveBeenCalledTimes(1);
  });

  it("stays usable after being cleared and drops answers requested before it", async () => {
    let answer: (value: Response) => void = () => {};
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => (answer = resolve)),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            cursor: 2,
            collections: { "ledger.entries": [entity("b", 1)] },
          }),
          { headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const store = new EntityStore();
    const stale = store.ensure(["ledger.entries"]);
    store.clear();
    await store.ensure(["ledger.entries"]);
    answer(
      new Response(
        JSON.stringify({
          cursor: 1,
          collections: { "ledger.entries": [entity("a", 1)] },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    await stale;
    expect(entitiesOf(store.getState(), "ledger.entries")).toEqual([
      entity("b", 1),
    ]);
  });
});

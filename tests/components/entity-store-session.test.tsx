import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  clearPrivateQueryCache,
  currentEntityStore,
  getPrivateEntityStore,
  handlePrivateSessionFailure,
} from "@/lib/private-query-client";
import { entitiesOf } from "@/modules/sync/read-models/entity-state";
import { jsonResponse } from "./render";

afterEach(() => vi.unstubAllGlobals());

const loadedStore = async (scope: string) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      jsonResponse({
        cursor: 1,
        collections: {
          "ledger.entries": [{ id: "e", version: 1, amount: "9.99" }],
        },
      }),
    ),
  );
  const client = new QueryClient();
  const store = getPrivateEntityStore(scope, client);
  await store.ensure(["ledger.entries"]);
  expect(entitiesOf(store.getState(), "ledger.entries")).toHaveLength(1);
  return { client, store };
};

it("forgets every synced entity on logout", async () => {
  const { store } = await loadedStore("tenant-logout");
  expect(currentEntityStore()).toBe(store);
  clearPrivateQueryCache();
  expect(store.getState().collections).toEqual({});
  expect(currentEntityStore()).toBeUndefined();
});

it("forgets every synced entity when the session expires", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  const { client, store } = await loadedStore("tenant-expired");
  handlePrivateSessionFailure(client, 401, "unauthenticated");
  expect(store.getState().collections).toEqual({});
  expect(currentEntityStore()).toBeUndefined();
});

it("starts empty for another tenant", async () => {
  const { client, store } = await loadedStore("tenant-a");
  const next = getPrivateEntityStore("tenant-b", client);
  expect(next).not.toBe(store);
  expect(store.getState().collections).toEqual({});
  expect(next.getState().collections).toEqual({});
});

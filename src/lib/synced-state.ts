"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { SyncCollection } from "@/modules/sync/contracts/collections";
import {
  emptyEntityState,
  type EntityState,
} from "@/modules/sync/read-models/entity-state";
import { useEntityStore } from "./private-query-client";

/** The server never has the tab's entities; hydration starts from the same empty state. */
const serverState = emptyEntityState();
const serverSnapshot = () => serverState;

/** What the tab already holds, without asking for anything that is missing. */
export function useLoadedState() {
  const store = useEntityStore();
  return useSyncExternalStore(store.subscribe, store.getState, serverSnapshot);
}

/**
 * The synced state once every collection a screen needs is loaded, or null while loading. The
 * screen computes its view with the shared read models; nothing is fetched per screen.
 */
export function useSyncedState(collections: readonly SyncCollection[]): {
  state: EntityState | null;
  error: boolean;
  retry: () => void;
} {
  const store = useEntityStore();
  const state = useSyncExternalStore(
    store.subscribe,
    store.getState,
    serverSnapshot,
  );
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = collections.join(",");
  useEffect(() => {
    let active = true;
    store
      .ensure(key.split(",") as SyncCollection[])
      .then(() => active && setError(false))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, [store, key, attempt]);
  const ready = collections.every((name) => state.collections[name]);
  return {
    state: ready ? state : null,
    error: !ready && error,
    retry: () => setAttempt((value) => value + 1),
  };
}

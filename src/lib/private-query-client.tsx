"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { EntityStore } from "./entity-store";
import {
  syncCollections,
  type SyncCollection,
} from "@/modules/sync/contracts/collections";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

export const privateQuerySessionChannel = "vintilha-private-session";
const localSessionSource =
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
type SessionDestination = "/login" | "/change-password";
type SessionChange = {
  type: "session-changed";
  source: string;
  destination: SessionDestination;
};

function createQueryClient() {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError(error, query) {
        if (query.queryKey[0] !== "private") return;
        const failure = error as { status?: unknown; code?: unknown };
        handlePrivateSessionFailure(client, failure.status, failure.code);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 15 * 60_000,
        refetchOnWindowFocus: true,
        retry: false,
      },
    },
  });
  return client;
}

let browserQueryClient: { scope: string; client: QueryClient } | undefined;
let browserEntityStore: { scope: string; store: EntityStore } | undefined;

/** The tab's entity store for this tenant; a new tenant starts empty. */
export function getPrivateEntityStore(scope: string, client: QueryClient) {
  const create = () =>
    new EntityStore((error) =>
      handlePrivateSessionFailure(client, error.status, error.code),
    );
  if (typeof window === "undefined") return create();
  if (browserEntityStore?.scope !== scope) {
    browserEntityStore?.store.clear();
    browserEntityStore = { scope, store: create() };
  }
  return browserEntityStore.store;
}
/** The tab's current entity store, for writes made outside React state (forms with fetch). */
export function currentEntityStore() {
  return browserEntityStore?.store;
}
const EntityStoreContext = createContext<EntityStore | null>(null);
/** Provides a given entity store; the private area and tests use it. */
export const EntityStoreProvider = EntityStoreContext.Provider;
let detachedEntityStore: EntityStore | undefined;
/** The private area's store; outside it, an isolated one that nothing else shares. */
export function useEntityStore() {
  const store = useContext(EntityStoreContext);
  if (store) return store;
  detachedEntityStore ??= new EntityStore();
  return detachedEntityStore;
}
/** Interval of the feed read while the tab is visible (no live events before phase 5). */
export const entitySyncIntervalMs = 30_000;
/** Delay before loading the other areas' collections, after the first screen. */
export const entityPreloadDelayMs = 1_500;
const handledSessionFailures = new WeakSet<QueryClient>();

export function getPrivateQueryClient(scope: string) {
  if (typeof window === "undefined") return createQueryClient();
  if (browserQueryClient?.scope !== scope) {
    browserQueryClient?.client.clear();
    browserQueryClient = { scope, client: createQueryClient() };
  }
  return browserQueryClient.client;
}

function clearAndBroadcastPrivateSession(
  client?: QueryClient,
  destination: SessionDestination = "/login",
) {
  client?.removeQueries({ queryKey: ["private"] });
  browserQueryClient?.client.clear();
  browserEntityStore?.store.clear();
  browserEntityStore = undefined;
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(privateQuerySessionChannel);
    channel.postMessage({
      type: "session-changed",
      source: localSessionSource,
      destination,
    } satisfies SessionChange);
    channel.close();
  }
}

export function clearPrivateQueryCache() {
  if (browserQueryClient)
    handledSessionFailures.delete(browserQueryClient.client);
  clearAndBroadcastPrivateSession();
}

/** A revoked session must discard sibling financial results before navigation. */
export function handlePrivateSessionFailure(
  client: QueryClient,
  status: unknown,
  code: unknown,
) {
  if (status !== 401 && !(status === 403 && code === "passwordChangeRequired"))
    return false;
  if (handledSessionFailures.has(client)) return true;
  handledSessionFailures.add(client);
  const destination = status === 403 ? "/change-password" : "/login";
  clearAndBroadcastPrivateSession(client, destination);
  if (typeof window !== "undefined") {
    window.location.assign(new URL(destination, window.location.origin).href);
  }
  return true;
}

export function PrivateQueryProvider({
  children,
  scope,
}: {
  children: ReactNode;
  scope: string;
}) {
  const [client] = useState(() => getPrivateQueryClient(scope));
  const [store] = useState(() => getPrivateEntityStore(scope, client));
  useEffect(() => {
    // The feed covers what other tabs, devices and the worker changed: on focus, when the
    // network returns, and on an interval while the tab is visible.
    const catchUp = () => {
      if (document.visibilityState === "visible") void store.catchUp();
    };
    const timer = window.setInterval(catchUp, entitySyncIntervalMs);
    // After the first screen, every synced collection loads in the background, so moving between
    // areas shows values at once instead of a skeleton.
    const preload = window.setTimeout(() => {
      void store
        .ensure(Object.keys(syncCollections) as SyncCollection[])
        .catch(() => undefined);
    }, entityPreloadDelayMs);
    window.addEventListener("focus", catchUp);
    window.addEventListener("online", catchUp);
    document.addEventListener("visibilitychange", catchUp);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(preload);
      window.removeEventListener("focus", catchUp);
      window.removeEventListener("online", catchUp);
      document.removeEventListener("visibilitychange", catchUp);
    };
  }, [store]);
  useEffect(() => {
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(privateQuerySessionChannel);
    const clearOnSessionChange = (event: MessageEvent) => {
      const change = event.data as SessionChange | "session-changed";
      if (
        change !== "session-changed" &&
        (change?.type !== "session-changed" ||
          change.source === localSessionSource)
      )
        return;
      if (handledSessionFailures.has(client)) return;
      handledSessionFailures.add(client);
      client.clear();
      store.clear();
      const destination =
        change !== "session-changed" &&
        change.destination === "/change-password"
          ? "/change-password"
          : "/login";
      window.location.assign(new URL(destination, window.location.origin).href);
    };
    channel?.addEventListener("message", clearOnSessionChange);
    return () => {
      channel?.removeEventListener("message", clearOnSessionChange);
      channel?.close();
      client.clear();
      store.clear();
    };
  }, [client, store]);
  return (
    <QueryClientProvider client={client}>
      <EntityStoreContext.Provider value={store}>
        {children}
      </EntityStoreContext.Provider>
    </QueryClientProvider>
  );
}

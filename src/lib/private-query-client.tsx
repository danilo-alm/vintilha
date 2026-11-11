"use client";

import { useEffect, useState, type ReactNode } from "react";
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
    };
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

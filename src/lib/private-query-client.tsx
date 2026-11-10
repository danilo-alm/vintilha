"use client";

import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export const privateQuerySessionChannel = "vintilha-private-session";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 15 * 60_000,
        refetchOnWindowFocus: true,
        retry: false,
      },
    },
  });
}

let browserQueryClient: { scope: string; client: QueryClient } | undefined;

export function getPrivateQueryClient(scope: string) {
  if (typeof window === "undefined") return createQueryClient();
  if (browserQueryClient?.scope !== scope) {
    browserQueryClient?.client.clear();
    browserQueryClient = { scope, client: createQueryClient() };
  }
  return browserQueryClient.client;
}

export function clearPrivateQueryCache() {
  browserQueryClient?.client.clear();
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(privateQuerySessionChannel);
    channel.postMessage("session-changed");
    channel.close();
  }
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
      if (event.data !== "session-changed") return;
      client.clear();
      window.location.assign(new URL("/login", window.location.origin).href);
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

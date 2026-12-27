"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { confirmWrite } from "@/lib/confirmed-write";
import type { ConnectionsView } from "../read-models/connections";

/** The server refused because something changed, or because it already exists. */
export const isConflict = (failure: unknown) =>
  failure instanceof Error && failure.message === "conflict";

async function request<T>(path: string, body: unknown, client: QueryClient) {
  const reading = body === undefined;
  const response = await fetch(`/api/open-finance${path}`, {
    method: reading ? "GET" : "POST",
    cache: "no-store",
    headers: reading ? undefined : { "content-type": "application/json" },
    body: reading ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(response.status === 409 ? "conflict" : "request");
  const result = (await response.json()) as T;
  if (!reading)
    await confirmWrite(
      client,
      (result as { sync?: Parameters<typeof confirmWrite>[1] }).sync,
    );
  return result;
}

/** Every write goes through here, so the accounts and cards on other screens follow it. */
export function useFinanceRequest() {
  const client = useQueryClient();
  return useCallback(
    <T>(path: string, body: unknown = {}) => request<T>(path, body, client),
    [client],
  );
}

/** The connections live only in the memory of this page; nothing of them is kept by the browser. */
export function useConnections() {
  const client = useQueryClient();
  const [view, setView] = useState<ConnectionsView | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useCallback(
    () => request<ConnectionsView>("", undefined, client),
    [client],
  );
  useEffect(() => {
    let active = true;
    read().then(
      (next) => active && setView(next),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [read]);
  /** Null when it could not be read: what is on the screen stays there. */
  const reload = useCallback(async () => {
    const next = await read().catch(() => null);
    if (next) setView(next);
    return next;
  }, [read]);
  const retry = () => {
    setFailed(false);
    void reload().then((next) => setFailed(!next));
  };
  return { view, failed, reload, retry };
}

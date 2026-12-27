import { useCallback, useEffect, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { confirmWrite } from "@/lib/confirmed-write";
import type { ConnectionsView } from "./read-models/connections";

/** Reads without a method, and writes with one. Refusals throw; `isConflict` tells one from the rest. */
export type FinanceRequest = <T>(
  path: string,
  method?: "POST" | "PUT" | "DELETE",
  body?: unknown,
) => Promise<T>;

/** The server refused because something changed, or because the bank waits for the person. */
export const isConflict = (failure: unknown) =>
  failure instanceof Error && failure.message === "conflict";

/** Every write goes through here, so the accounts and cards on other screens follow it. */
export function financeRequest(
  send: (url: string, init: RequestInit) => Promise<Response>,
  client: QueryClient,
  {
    entities,
    onRefused,
  }: {
    entities?: Parameters<typeof confirmWrite>[2];
    onRefused?: (response: Response) => Promise<void>;
  } = {},
): FinanceRequest {
  return async <T>(
    path: string,
    method?: "POST" | "PUT" | "DELETE",
    body: unknown = {},
  ) => {
    const carries = method === "POST" || method === "PUT";
    const response = await send(`/api/open-finance${path}`, {
      method: method ?? "GET",
      cache: "no-store",
      headers: carries ? { "content-type": "application/json" } : undefined,
      body: carries ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      await onRefused?.(response);
      throw new Error(response.status === 409 ? "conflict" : "request");
    }
    const result = (await response.json()) as T;
    if (method)
      await confirmWrite(
        client,
        (result as { sync?: Parameters<typeof confirmWrite>[1] }).sync,
        entities,
      );
    return result;
  };
}

/** The connections live only in the memory of the screen; nothing of them is kept on the device. */
export function useConnections(request: FinanceRequest) {
  const [view, setView] = useState<ConnectionsView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    request<ConnectionsView>("").then(
      (next) => active && setView(next),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [request]);
  /** Null when it could not be read: what is on the screen stays there. */
  const reload = useCallback(async () => {
    const next = await request<ConnectionsView>("").catch(() => null);
    if (next) setView(next);
    return next;
  }, [request]);
  const retry = () => {
    setFailed(false);
    void reload().then((next) => setFailed(!next));
  };
  return { view, failed, reload, retry };
}

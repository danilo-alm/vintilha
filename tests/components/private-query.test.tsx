import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { confirmWrite } from "@/lib/confirmed-write";
import { EntityStore } from "@/lib/entity-store";
import {
  PrivatePageQueryError,
  usePrivatePageQuery,
} from "@/lib/private-page-query";
import { cachedRead } from "./render";
import {
  clearPrivateQueryCache,
  getPrivateQueryClient,
  PrivateQueryProvider,
  privateQuerySessionChannel,
} from "@/lib/private-query-client";

class MemoryBroadcastChannel {
  static channels: MemoryBroadcastChannel[] = [];
  private listeners = new Set<(event: MessageEvent) => void>();

  constructor(readonly name: string) {
    MemoryBroadcastChannel.channels.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    if (type === "message")
      this.listeners.add(listener as (event: MessageEvent) => void);
  }

  removeEventListener(type: string, listener: EventListener) {
    if (type === "message")
      this.listeners.delete(listener as (event: MessageEvent) => void);
  }

  postMessage(data: unknown) {
    for (const channel of MemoryBroadcastChannel.channels) {
      if (channel === this || channel.name !== this.name) continue;
      for (const listener of channel.listeners)
        listener({ data } as MessageEvent);
    }
  }

  close() {
    MemoryBroadcastChannel.channels = MemoryBroadcastChannel.channels.filter(
      (channel) => channel !== this,
    );
  }
}

describe("private reads", () => {
  it("clears the prior tenant's browser data when the authorized scope changes", () => {
    const first = getPrivateQueryClient("synthetic-tenant-a");
    first.setQueryData(["private", "balances"], [{ balance: "12.34" }]);
    first.setQueryData(cachedRead("summary"), {
      goals: { totalReserved: "12.34", count: 1 },
    });
    const second = getPrivateQueryClient("synthetic-tenant-b");
    expect(second).not.toBe(first);
    expect(second.getQueryData(["private", "balances"])).toBeUndefined();
    expect(second.getQueryData(cachedRead("summary"))).toBeUndefined();
    expect(first.getQueryData(["private", "balances"])).toBeUndefined();
    expect(first.getQueryData(cachedRead("summary"))).toBeUndefined();
    second.setQueryData(["private", "balances"], [{ balance: "56.78" }]);
    clearPrivateQueryCache();
    expect(second.getQueryData(["private", "balances"])).toBeUndefined();
  });
  it("clears private data in other tabs when the signed-in identity changes", () => {
    vi.stubGlobal("BroadcastChannel", MemoryBroadcastChannel);
    const assign = vi.fn();
    vi.stubGlobal("location", {
      origin: "http://vintilha.test",
      assign,
    });
    const scope = "synthetic-session-change-tenant";
    const client = getPrivateQueryClient(scope);
    const view = render(
      <PrivateQueryProvider scope={scope}>
        <span>Private workspace</span>
      </PrivateQueryProvider>,
    );
    client.setQueryData(["private", "balances"], [{ balance: "12.34" }]);

    const otherTab = new MemoryBroadcastChannel(privateQuerySessionChannel);
    act(() => otherTab.postMessage("session-changed"));
    expect(client.getQueryData(["private", "balances"])).toBeUndefined();
    expect(assign).toHaveBeenCalledWith("http://vintilha.test/login");

    assign.mockClear();
    client.setQueryData(["private", "balances"], [{ balance: "56.78" }]);
    const received = vi.fn();
    const listener = new MemoryBroadcastChannel(privateQuerySessionChannel);
    listener.addEventListener("message", received);
    clearPrivateQueryCache();
    expect(client.getQueryData(["private", "balances"])).toBeUndefined();
    expect(received).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "session-changed",
          destination: "/login",
        }),
      }),
    );
    expect(assign).not.toHaveBeenCalled();
    listener.close();
    otherTab.close();
    view.unmount();
  });
  it("preserves a private API validation status without exposing response details", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "invalid" }), { status: 400 }),
      ),
    );
    const { result } = renderHook(
      () =>
        usePrivatePageQuery(
          cachedRead("invalid"),
          "/api/reports/versions/synthetic-invalid/page",
        ),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() =>
      expect(result.current.error).toBeInstanceOf(PrivatePageQueryError),
    );
    expect((result.current.error as PrivatePageQueryError).status).toBe(400);
    expect((result.current.error as PrivatePageQueryError).code).toBe(
      "invalid",
    );
  });

  it("applies a confirmed write to the entities and refetches an online read on screen", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ version: 1 })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ version: 2 })));
    vi.stubGlobal("fetch", fetcher);
    const entities = new EntityStore();
    const applyWrite = vi.spyOn(entities, "applyWrite");
    const catchUp = vi.spyOn(entities, "catchUp");
    const { result } = renderHook(
      () =>
        usePrivatePageQuery<{ version: number }>(
          cachedRead("report"),
          "/api/reports/versions/synthetic-report/page",
        ),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.data?.version).toBe(1));
    client.setQueryData(cachedRead("inactive"), { version: 1 });
    const sync = { cursor: 7, changes: [] };
    await act(async () => {
      await confirmWrite(client, sync, entities);
    });
    expect(applyWrite).toHaveBeenCalledWith(sync);
    expect(catchUp).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.data?.version).toBe(2));
    expect(client.getQueryState(cachedRead("inactive"))).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("catches up from the feed when a confirmed write carries no entities", async () => {
    const entities = new EntityStore();
    const catchUp = vi.spyOn(entities, "catchUp").mockResolvedValue(undefined);
    await confirmWrite(new QueryClient(), undefined, entities);
    expect(catchUp).toHaveBeenCalledOnce();
  });
});

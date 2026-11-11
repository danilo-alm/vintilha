import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import {
  invalidatePrivateMutation,
  privateQueryKeys,
  PrivateQueryError,
  useImportsQuery,
  useLedgerQuery,
} from "@/lib/private-query";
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

describe("private ledger query", () => {
  it("reuses the authorized import collection within the tab memory cache", async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 60_000, gcTime: 60_000, retry: false },
      },
    });
    const requested: string[] = [];
    let accountName = "Conta sintética";
    let batchFileName = "extrato-sintetico.csv";
    const fetcher = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requested.push(String(input));
        expect(init).toMatchObject({
          credentials: "same-origin",
          cache: "no-store",
        });
        if (String(input) !== "/api/imports")
          throw new Error(`Unexpected private query ${String(input)}`);
        return new Response(
          JSON.stringify({
            batches: [{ id: "synthetic-batch", fileName: batchFileName }],
            accounts: [
              {
                id: "synthetic-account",
                nickname: accountName,
                institutionId: null,
              },
            ],
            cards: [
              {
                id: "synthetic-card",
                nickname: "Cartão sintético",
                institutionId: null,
              },
            ],
          }),
        );
      },
    );
    vi.stubGlobal("fetch", fetcher);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const first = renderHook(() => useImportsQuery(), { wrapper });
    await waitFor(() => {
      expect(first.result.current.data?.batches[0]?.id).toBe("synthetic-batch");
      expect(first.result.current.data?.accounts[0]?.id).toBe(
        "synthetic-account",
      );
      expect(first.result.current.data?.cards[0]?.id).toBe("synthetic-card");
    });
    first.unmount();

    const revisit = renderHook(() => useImportsQuery(), { wrapper });
    expect(revisit.result.current.data?.batches[0]?.id).toBe("synthetic-batch");
    expect(revisit.result.current.data?.cards[0]?.id).toBe("synthetic-card");
    expect(requested).toEqual(["/api/imports"]);

    accountName = "Conta renomeada sintética";
    await act(async () => {
      await invalidatePrivateMutation(
        client,
        "/api/cards/synthetic-card",
        "PATCH",
        { action: "edit" },
      );
    });
    await waitFor(() =>
      expect(revisit.result.current.data?.accounts[0]?.nickname).toBe(
        "Conta renomeada sintética",
      ),
    );
    expect(requested).toEqual(["/api/imports", "/api/imports"]);

    batchFileName = "novo-lote-sintetico.csv";
    await act(async () => {
      await invalidatePrivateMutation(client, "/api/imports", "POST", {
        synthetic: true,
      });
    });
    await waitFor(() =>
      expect(revisit.result.current.data?.batches[0]?.fileName).toBe(
        "novo-lote-sintetico.csv",
      ),
    );
    expect(requested).toEqual(["/api/imports", "/api/imports", "/api/imports"]);
    revisit.unmount();
    client.clear();
  });

  it("clears the prior tenant's browser data when the authorized scope changes", () => {
    const first = getPrivateQueryClient("synthetic-tenant-a");
    first.setQueryData(["private", "balances"], [{ balance: "12.34" }]);
    first.setQueryData(privateQueryKeys.planningSummary, {
      goals: { totalReserved: "12.34", count: 1 },
    });
    const second = getPrivateQueryClient("synthetic-tenant-b");
    expect(second).not.toBe(first);
    expect(second.getQueryData(["private", "balances"])).toBeUndefined();
    expect(
      second.getQueryData(privateQueryKeys.planningSummary),
    ).toBeUndefined();
    expect(first.getQueryData(["private", "balances"])).toBeUndefined();
    expect(
      first.getQueryData(privateQueryKeys.planningSummary),
    ).toBeUndefined();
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
    const { result } = renderHook(() => useLedgerQuery("from=invalid"), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() =>
      expect(result.current.error).toBeInstanceOf(PrivateQueryError),
    );
    expect((result.current.error as PrivateQueryError).status).toBe(400);
    expect((result.current.error as PrivateQueryError).code).toBe("invalid");
  });
  it("reuses a visited filtered result in browser memory and separates other filters", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ entries: [{ id: "synthetic-entry" }] }), {
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const first = renderHook(
      () => useLedgerQuery("status=posted&accountIds=synthetic-a"),
      { wrapper },
    );
    await waitFor(() =>
      expect(first.result.current.data?.entries).toHaveLength(1),
    );
    first.unmount();

    const revisit = renderHook(
      () => useLedgerQuery("accountIds=synthetic-a&status=posted"),
      { wrapper },
    );
    expect(revisit.result.current.data?.entries).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    revisit.unmount();

    const filtered = renderHook(
      () => useLedgerQuery("status=pending&accountIds=synthetic-a"),
      { wrapper },
    );
    await waitFor(() =>
      expect(filtered.result.current.data?.entries).toHaveLength(1),
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("refetches an active ledger query after the server confirms a movement", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ entries: [] })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ entries: [{ id: "synthetic-new-entry" }] }),
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useLedgerQuery("status=posted"), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.data?.entries).toHaveLength(0));
    await act(async () => {
      await invalidatePrivateMutation(client, "/api/ledger/entries", "POST");
    });
    await waitFor(() =>
      expect(result.current.data?.entries[0]?.id).toBe("synthetic-new-entry"),
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

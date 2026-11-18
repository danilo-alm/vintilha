import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  clearPrivateQueryCache,
  getPrivateQueryClient,
  PrivateQueryProvider,
  privateQuerySessionChannel,
} from "@/lib/private-query-client";
import { usePrivatePageQuery } from "@/lib/private-page-query";
import { useMutation } from "@/modules/transactions/components/mutation";
import { cachedRead, jsonResponse, stubFetch } from "./render";

const posted: Array<{ name: string; data: unknown }> = [];

class RecordingBroadcastChannel {
  static channels: RecordingBroadcastChannel[] = [];
  private listeners = new Set<(event: MessageEvent) => void>();
  constructor(readonly name: string) {
    RecordingBroadcastChannel.channels.push(this);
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
    posted.push({ name: this.name, data });
    for (const channel of RecordingBroadcastChannel.channels) {
      if (channel === this || channel.name !== this.name) continue;
      for (const listener of channel.listeners)
        listener({ data } as MessageEvent);
    }
  }
  close() {
    RecordingBroadcastChannel.channels =
      RecordingBroadcastChannel.channels.filter((channel) => channel !== this);
  }
}

function browser() {
  posted.length = 0;
  vi.stubGlobal("BroadcastChannel", RecordingBroadcastChannel);
  const assign = vi.fn();
  vi.stubGlobal("location", {
    origin: "http://vintilha.test",
    assign,
  });
  return assign;
}

describe("private session cache", () => {
  it.each([
    [401, { error: "unauthenticated" }, "/login"],
    [403, { error: "passwordChangeRequired" }, "/change-password"],
  ])(
    "clears another cached private query when a private query receives %i",
    async (status, body, destination) => {
      const assign = browser();
      const scope = `synthetic-revoked-${status}`;
      const client = getPrivateQueryClient(scope);
      client.setQueryData(cachedRead("balances"), [
        { syntheticBalance: "123.45" },
      ]);
      stubFetch(jsonResponse(body, status));
      renderHook(
        () =>
          usePrivatePageQuery(
            cachedRead("detail"),
            "/api/reports/versions/synthetic-detail/page",
          ),
        {
          wrapper: ({ children }) => (
            <PrivateQueryProvider scope={scope}>
              {children}
            </PrivateQueryProvider>
          ),
        },
      );

      await waitFor(() => {
        expect(client.getQueryData(cachedRead("balances"))).toBeUndefined();
        expect(posted).toContainEqual({
          name: privateQuerySessionChannel,
          data: expect.objectContaining({
            type: "session-changed",
            destination,
          }),
        });
      });
      expect(assign).toHaveBeenCalledWith(`http://vintilha.test${destination}`);
      expect(assign).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps other private queries after a forbidden response", async () => {
    const assign = browser();
    const scope = "synthetic-forbidden-query";
    const client = getPrivateQueryClient(scope);
    client.setQueryData(cachedRead("balances"), [
      { syntheticBalance: "123.45" },
    ]);
    stubFetch(jsonResponse({ error: "forbidden" }, 403));
    const { result } = renderHook(
      () =>
        usePrivatePageQuery(
          cachedRead("detail"),
          "/api/reports/versions/synthetic-detail/page",
        ),
      {
        wrapper: ({ children }) => (
          <PrivateQueryProvider scope={scope}>{children}</PrivateQueryProvider>
        ),
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(cachedRead("balances"))).toEqual([
      { syntheticBalance: "123.45" },
    ]);
    expect(posted).toEqual([]);
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    [401, { error: "unauthenticated" }, true, "/login"],
    [403, { error: "passwordChangeRequired" }, true, "/change-password"],
    [403, { error: "forbidden" }, false, null],
  ])(
    "handles a mutation response with status %i and body %j",
    async (status, body, clears, destination) => {
      const assign = browser();
      const client = new QueryClient();
      client.setQueryData(cachedRead("balances"), [
        { syntheticBalance: "123.45" },
      ]);
      stubFetch(jsonResponse(body, status));
      const { result } = renderHook(() => useMutation(), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      });

      await act(async () => {
        await result.current.send("/api/ledger/entries", "POST", {});
      });
      expect(client.getQueryData(cachedRead("balances"))).toEqual(
        clears ? undefined : [{ syntheticBalance: "123.45" }],
      );
      expect(posted).toHaveLength(clears ? 1 : 0);
      if (clears)
        expect(assign).toHaveBeenCalledWith(
          `http://vintilha.test${destination}`,
        );
      else expect(assign).not.toHaveBeenCalled();
      if (clears) expect(assign).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps the current tab's chosen navigation while notifying other tabs", () => {
    const assign = browser();
    const scope = "synthetic-login-tab";
    const client = getPrivateQueryClient(scope);
    const view = renderHook(() => null, {
      wrapper: ({ children }) => (
        <PrivateQueryProvider scope={scope}>{children}</PrivateQueryProvider>
      ),
    });
    client.setQueryData(cachedRead("balances"), [
      { syntheticBalance: "123.45" },
    ]);

    act(() => clearPrivateQueryCache());
    expect(client.getQueryData(cachedRead("balances"))).toBeUndefined();
    expect(assign).not.toHaveBeenCalled();
    expect(posted).toContainEqual({
      name: privateQuerySessionChannel,
      data: expect.objectContaining({
        type: "session-changed",
        destination: "/login",
      }),
    });

    const otherTab = new RecordingBroadcastChannel(privateQuerySessionChannel);
    act(() => otherTab.postMessage("session-changed"));
    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("http://vintilha.test/login");
    otherTab.close();
    view.unmount();
  });

  it("clears a second tab and opens password change when notified", () => {
    const assign = browser();
    const scope = "synthetic-other-tab-password-change";
    const client = getPrivateQueryClient(scope);
    const view = renderHook(() => null, {
      wrapper: ({ children }) => (
        <PrivateQueryProvider scope={scope}>{children}</PrivateQueryProvider>
      ),
    });
    client.setQueryData(cachedRead("balances"), [
      { syntheticBalance: "123.45" },
    ]);
    const otherTab = new RecordingBroadcastChannel(privateQuerySessionChannel);
    act(() =>
      otherTab.postMessage({
        type: "session-changed",
        source: "synthetic-other-tab",
        destination: "/change-password",
      }),
    );

    expect(client.getQueryData(cachedRead("balances"))).toBeUndefined();
    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("http://vintilha.test/change-password");
    otherTab.close();
    view.unmount();
  });
});

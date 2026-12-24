import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { FormDialogContext } from "@/components/ui/form-dialog-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { cachedRead, jsonResponse, renderUi, stubFetch } from "./render";

describe("useMutation", () => {
  const hook = () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    return {
      ...renderHook(() => useMutation(), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }),
      client,
    };
  };
  it("invalidates balances and ledger only after a confirmed movement", async () => {
    const spy = stubFetch(
      jsonResponse({ error: "conflict" }, 409),
      jsonResponse({ entry: { id: "synthetic-entry" } }),
    );
    const { result, client } = hook();
    client.setQueryData(cachedRead("ledger"), {
      entries: [],
    });
    client.setQueryData(cachedRead("balances"), []);
    await act(async () => {
      await result.current.send("/api/ledger/entries", "POST", {});
    });
    expect(client.getQueryState(cachedRead("balances"))?.isInvalidated).toBe(
      false,
    );
    await act(async () => {
      await result.current.send("/api/ledger/entries", "POST", {});
    });
    expect(client.getQueryState(cachedRead("balances"))).toBeUndefined();
    expect(client.getQueryState(cachedRead("ledger"))).toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it("sends JSON and returns the answer", async () => {
    const spy = stubFetch(jsonResponse({ id: "1" }));
    const { result } = hook();
    let answer: unknown;
    await act(async () => {
      answer = await result.current.send("/api/x", "POST", { a: 1 });
    });
    expect(answer).toEqual({ id: "1" });
    expect(spy).toHaveBeenCalledWith("/api/x", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"a":1}',
    });
    expect(result.current.error).toBeNull();
  });
  it.each([
    [400, "invalid"],
    [401, "unauthenticated"],
    [404, "notFound"],
    [409, "conflict"],
    [429, "capacity"],
    [403, "unavailable"],
    [500, "unavailable"],
    [503, "unavailable"],
  ])("maps HTTP %i to %s", async (status, failure) => {
    stubFetch(jsonResponse({}, status));
    const { result } = hook();
    let answer: unknown = "unset";
    await act(async () => {
      answer = await result.current.send("/api/x", "POST", {});
    });
    expect(answer).toBeNull();
    expect(result.current.error).toBe(failure);
  });
  it("treats a network failure as unavailable", async () => {
    stubFetch(new Error("offline"));
    const { result } = hook();
    await act(async () => {
      await result.current.send("/api/x", "POST", {});
    });
    expect(result.current.error).toBe("unavailable");
    expect(result.current.pending).toBe(false);
  });
  it("treats an unreadable success as unavailable", async () => {
    stubFetch(new Response("not json", { status: 200 }));
    const { result } = hook();
    await act(async () => {
      await result.current.send("/api/x", "POST", {});
    });
    expect(result.current.error).toBe("unavailable");
  });
  it("sends a second submit only after the first has finished", async () => {
    let release!: (value: Response) => void;
    const spy = vi.fn(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    vi.stubGlobal("fetch", spy);
    const { result } = hook();
    let second: unknown = "unset";
    await act(async () => {
      void result.current.send("/api/x", "POST", {});
      second = await result.current.send("/api/x", "POST", {});
    });
    expect(second).toBeNull();
    expect(spy).toHaveBeenCalledOnce();
    expect(result.current.pending).toBe(true);
    await act(async () => release(jsonResponse({})));
    expect(result.current.pending).toBe(false);
    await act(async () => {
      void result.current.send("/api/x", "POST", {});
    });
    expect(spy).toHaveBeenCalledTimes(2);
    await act(async () => release(jsonResponse({})));
  });
  it("clears the previous failure when trying again", async () => {
    stubFetch(jsonResponse({}, 409), jsonResponse({}));
    const { result } = hook();
    await act(async () => {
      await result.current.send("/api/x", "POST", {});
    });
    expect(result.current.error).toBe("conflict");
    await act(async () => {
      await result.current.send("/api/x", "POST", {});
    });
    expect(result.current.error).toBeNull();
  });
  describe("creating an item once", () => {
    // The drafts outlive the component, so each case creates another item.
    let id = "";
    beforeEach(() => {
      id = crypto.randomUUID();
    });
    const taken = () =>
      jsonResponse({ error: "conflict", current: { id, version: 1 } }, 409);
    const attempt = async (
      result: { current: ReturnType<typeof useMutation> },
      body: object,
    ) => {
      let answer: unknown = "unset";
      await act(async () => {
        answer = await result.current.create("/api/cards", body, id);
      });
      return answer;
    };
    it("takes the item already there as created when the first answer was lost", async () => {
      const spy = stubFetch(new Error("offline"), taken());
      const { result } = hook();
      expect(await attempt(result, { nickname: "A" })).toBeNull();
      expect(await attempt(result, { nickname: "A" })).toEqual({});
      expect(result.current.error).toBeNull();
      for (const [, init] of spy.mock.calls)
        expect(init!.headers).toMatchObject({ "X-Entity-Ids": id });
    });
    it("shows the conflict when what was typed changed after the lost answer", async () => {
      stubFetch(new Error("offline"), taken());
      const { result } = hook();
      await attempt(result, { nickname: "A" });
      expect(await attempt(result, { nickname: "B" })).toBeNull();
      expect(result.current.error).toBe("conflict");
    });
    it("does not take another conflict, nor a refusal, for a lost answer", async () => {
      stubFetch(jsonResponse({}, 400), taken(), jsonResponse({}, 409));
      const { result } = hook();
      await attempt(result, { nickname: "A" });
      expect(await attempt(result, { nickname: "A" })).toBeNull();
      expect(await attempt(result, { nickname: "A" })).toBeNull();
      expect(result.current.error).toBe("conflict");
    });
  });
  it("holds the surrounding dialog open while working", async () => {
    stubFetch(jsonResponse({}));
    const setPending = vi.fn();
    const client = new QueryClient();
    const { result } = renderHook(() => useMutation(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <FormDialogContext
            value={{
              container: null,
              pending: false,
              preserveRoute: false,
              close: vi.fn(),
              setPending,
              complete: vi.fn(),
            }}
          >
            {children}
          </FormDialogContext>
        </QueryClientProvider>
      ),
    });
    await act(async () => {
      await result.current.send("/api/x", "POST", {});
    });
    expect(setPending.mock.calls).toEqual([[true], [false]]);
  });
});

describe("MutationError", () => {
  it("is absent without a failure", () => {
    const { container } = renderUi(<MutationError error={null} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("takes focus and offers the way back", async () => {
    renderUi(<MutationError error="conflict" reviewHref="/app/cards" />);
    const alert = screen.getByRole("alert");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByRole("link")).toHaveAttribute("href", "/app/cards");
  });
  it("sends an expired session home, not to the review link", () => {
    renderUi(<MutationError error="unauthenticated" reviewHref="/app/cards" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/");
  });
  it("prefers a specific message and drops the generic link", () => {
    renderUi(<MutationError error="invalid" message="Data fora do período" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Data fora do período");
    expect(screen.queryByRole("link")).toBeNull();
  });
  it.each([
    "invalid",
    "conflict",
    "unauthenticated",
    "notFound",
    "capacity",
    "unavailable",
  ] as const)("has its %s message in both languages", (error) => {
    for (const locale of ["pt-BR", "en"] as const) {
      const { unmount } = renderUi(<MutationError error={error} />, { locale });
      expect(screen.getByRole("alert").textContent).toBeTruthy();
      unmount();
    }
  });
});

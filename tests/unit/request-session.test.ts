import { afterEach, describe, expect, it, vi } from "vitest";
import {
  sessionOwner,
  sessionReuseMs,
  withRequestSession,
} from "@/adapters/identity/request-session";

afterEach(() => vi.useRealTimers());

describe("session checks of one request", () => {
  it("reuses a confirmed owner by credential and confirms it again at the end", async () => {
    const one = vi.fn(async () => "one");
    const two = vi.fn(async () => "two");
    await withRequestSession(async () => {
      expect(await sessionOwner("a", one)).toBe("one");
      expect(await sessionOwner("b", two)).toBe("two");
      expect(await sessionOwner("a", one)).toBe("one");
      expect(one).toHaveBeenCalledTimes(1);
      expect(two).toHaveBeenCalledTimes(1);
    });
    expect(one).toHaveBeenCalledTimes(2);
    expect(two).toHaveBeenCalledTimes(2);
  });
  it("always checks when asked for a fresh answer, and outside a request", async () => {
    const check = vi.fn(async () => "owner");
    await sessionOwner("a", check);
    await sessionOwner("a", check);
    expect(check).toHaveBeenCalledTimes(2);
    await withRequestSession(async () => {
      await sessionOwner("a", check);
      await sessionOwner("a", check, { fresh: true });
    });
    expect(check).toHaveBeenCalledTimes(5);
  });
  it("does not remember a refusal", async () => {
    const check = vi.fn(async () => "owner");
    check.mockRejectedValueOnce(new Error("refused"));
    await withRequestSession(async () => {
      await expect(sessionOwner("a", check)).rejects.toThrow("refused");
      expect(await sessionOwner("a", check)).toBe("owner");
    });
  });
  it("withholds the result when the last check fails", async () => {
    const check = vi.fn(async () => "owner");
    await expect(
      withRequestSession(async () => {
        await sessionOwner("a", check);
        check.mockRejectedValue(new Error("revoked"));
        return "private";
      }),
    ).rejects.toThrow("revoked");
  });
  it("checks again after a few seconds and after the request ended", async () => {
    vi.useFakeTimers();
    const check = vi.fn(async () => "owner");
    let late: () => Promise<string>;
    await withRequestSession(async () => {
      await sessionOwner("a", check);
      vi.advanceTimersByTime(sessionReuseMs);
      await sessionOwner("a", check);
      expect(check).toHaveBeenCalledTimes(2);
      const { AsyncResource } = await import("node:async_hooks");
      late = AsyncResource.bind(() => sessionOwner("a", check));
    });
    expect(check).toHaveBeenCalledTimes(3);
    await late!();
    expect(check).toHaveBeenCalledTimes(4);
  });
});

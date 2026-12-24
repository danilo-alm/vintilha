import { describe, expect, it, vi } from "vitest";
import {
  markLifetimeMs,
  RefreshMarks,
} from "@/modules/jobs/application/refresh-marks";

function space(start = 5) {
  const state = { cursor: start, now: 1_000, day: "2026-11-10" };
  const marks = new RefreshMarks({
    now: () => state.now,
    today: () => state.day,
  });
  const compute = vi.fn(
    async (): Promise<{ cursor: number | null; changes: number }> => ({
      cursor: null,
      changes: 0,
    }),
  );
  const run = (key = "a") => marks.run(key, async () => state.cursor, compute);
  return { state, compute, run };
}

describe("skipping work when nothing changed", () => {
  it("computes the first time and after each change, and skips in between", async () => {
    const { state, run } = space();
    expect(await run()).toBe("computed");
    expect(await run()).toBe("skipped");
    state.cursor += 1;
    expect(await run()).toBe("computed");
    expect(await run()).toBe("skipped");
  });
  it("computes when the day turns and once an hour", async () => {
    const { state, run } = space();
    await run();
    state.day = "2026-11-11";
    expect(await run()).toBe("computed");
    state.now += markLifetimeMs - 1;
    expect(await run()).toBe("skipped");
    state.now += 1;
    expect(await run()).toBe("computed");
  });
  it("does not run again because of what it wrote itself", async () => {
    const { state, compute, run } = space();
    compute.mockImplementationOnce(async () => {
      state.cursor = 8;
      return { cursor: 8, changes: 3 };
    });
    expect(await run()).toBe("computed");
    expect(await run()).toBe("skipped");
  });
  it("runs again when somebody else wrote while it computed", async () => {
    const { state, compute, run } = space();
    // Another change took position 6; its own three came after.
    compute.mockImplementationOnce(async () => {
      state.cursor = 9;
      return { cursor: 9, changes: 3 };
    });
    await run();
    expect(await run()).toBe("computed");
    // The same with nothing of its own.
    state.cursor = 10;
    compute.mockImplementationOnce(async () => {
      state.cursor = 11;
      return { cursor: null, changes: 0 };
    });
    await run();
    expect(await run()).toBe("computed");
  });
  it("keeps nothing from a failure", async () => {
    const { state, compute, run } = space();
    await run();
    state.cursor += 1;
    compute.mockRejectedValueOnce(new Error("unavailable"));
    await expect(run()).rejects.toThrow("unavailable");
    expect(await run()).toBe("computed");
  });
  it("keeps one mark per space", async () => {
    const { run } = space();
    expect(await run("a")).toBe("computed");
    expect(await run("b")).toBe("computed");
    expect(await run("a")).toBe("skipped");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { trackBackSteps, type BackSteps } from "@/lib/back-steps";

const step = () =>
  (window.history.state as { flowStep?: { step: number } } | null)?.flowStep
    ?.step ?? 0;
const open: BackSteps[] = [];
const flow = (onBack: (steps: number) => boolean | void = () => undefined) => {
  const steps = trackBackSteps(onBack);
  open.push(steps);
  return steps;
};
afterEach(async () => {
  for (const steps of open.splice(0)) steps.stop();
  await waitFor(() => expect(step()).toBe(0));
});

describe("the entries of a flow in the history", () => {
  it("tells how many steps a jump undid", async () => {
    const back = vi.fn();
    flow(back).set(3);
    expect(step()).toBe(3);
    window.history.go(-2);
    await waitFor(() => expect(back).toHaveBeenCalledWith(2));
    expect(step()).toBe(1);
  });
  it("puts the entry back when the flow refuses to go back", async () => {
    const back = vi.fn(() => false);
    flow(back).set(2);
    window.history.back();
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(step()).toBe(2));
  });
  it("takes everything away before releasing the person to another page", async () => {
    const back = vi.fn();
    const steps = flow(back);
    steps.set(4);
    await steps.release();
    expect(step()).toBe(0);
    expect(back).not.toHaveBeenCalled();
  });
  it("skips the entries of a flow that is over", async () => {
    const steps = flow();
    steps.set(2);
    steps.stop();
    await waitFor(() => expect(step()).toBe(0));
    window.history.go(2);
    // Forward leads to an entry nobody answers for, and it is skipped.
    await new Promise((done) => setTimeout(done, 50));
    await waitFor(() => expect(step()).toBe(0));
  });
  it("does not pull the person back from a page a link already opened", async () => {
    const steps = flow();
    steps.set(2);
    window.history.pushState(null, "", "/app/elsewhere");
    await steps.release();
    expect(window.location.pathname).toBe("/app/elsewhere");
  });
  it("lets the person go even when the browser never answers", async () => {
    const steps = flow();
    steps.set(2);
    const go = vi
      .spyOn(window.history, "go")
      .mockImplementation(() => undefined);
    await steps.release();
    expect(go).toHaveBeenCalledTimes(1);
    // Nothing stayed waiting: the next use of the flow also clears what was left behind.
    go.mockRestore();
    steps.set(1);
    await steps.release();
    expect(step()).toBe(0);
  });
});

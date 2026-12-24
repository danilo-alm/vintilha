import { expect, it, vi } from "vitest";
import {
  captureCommits,
  reportCommit,
} from "@/adapters/postgres/committed-changes";

it("reaches the request from another instance of the module, as routes bundled apart share the services", async () => {
  vi.resetModules();
  const other = await import("@/adapters/postgres/committed-changes");
  expect(other.reportCommit).not.toBe(reportCommit);
  const { committed } = await captureCommits(async () => {
    other.reportCommit([], 7);
  });
  expect(committed.cursor).toBe(7);
});

it("keeps what one request committed out of another", async () => {
  const [first, second] = await Promise.all([
    captureCommits(async () => {
      await Promise.resolve();
      reportCommit([], 3);
    }),
    captureCommits(async () => reportCommit([], 5)),
  ]);
  expect(first.committed.cursor).toBe(3);
  expect(second.committed.cursor).toBe(5);
});

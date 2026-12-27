import { expect, it, vi } from "vitest";
import type { LocalCopy } from "~/data/local-copy";
import { syncReader } from "~/data/reader";

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const copy = {
  cursor: 7,
  collections: { "accounts.accounts": [{ id: "a" }] },
} as unknown as LocalCopy;
const snapshot = "/api/sync/snapshot?collections=";

it("answers a snapshot from the copy without the network", async () => {
  const request = vi.fn();
  const read = syncReader(request, copy);
  expect(await read(`${snapshot}accounts.accounts`)).toEqual({
    cursor: 7,
    collections: { "accounts.accounts": [{ id: "a" }] },
  });
  expect(request).not.toHaveBeenCalled();
});
it("asks the server when one collection is missing from the copy", async () => {
  const request = vi.fn(async () => answer({ cursor: 9, collections: {} }));
  const read = syncReader(request, copy);
  await read(`${snapshot}accounts.accounts,cards.cards`);
  expect(request).toHaveBeenCalledOnce();
});
it("drops the copy when the feed no longer reaches it", async () => {
  const request = vi.fn(async () => answer({ reset: true }));
  const read = syncReader(request, copy);
  await read("/api/sync/changes?since=7");
  await read(`${snapshot}accounts.accounts`);
  expect(request).toHaveBeenCalledTimes(2);
});
it("says the reason of a refusal", async () => {
  const read = syncReader(
    async () => answer({ error: "passwordChangeRequired" }, 403),
    null,
  );
  await expect(read("/api/sync/changes?since=0")).rejects.toMatchObject({
    status: 403,
    code: "passwordChangeRequired",
  });
});

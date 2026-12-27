import { EntitySyncError, type SyncReader } from "@/lib/entity-store";
import type { SyncCollection } from "@/modules/sync/contracts/collections";
import type { LocalCopy } from "./local-copy";

/**
 * Reads `/api/sync` for the entity store. A snapshot whose collections are all in the copy of this
 * device is answered by it; what changed since comes from the feed, like any other change.
 */
export function syncReader(
  request: (path: string) => Promise<Response>,
  copy: LocalCopy | null,
): SyncReader {
  let local = copy;
  return async <T>(path: string): Promise<T> => {
    const asked = /^\/api\/sync\/snapshot\?collections=(.+)$/
      .exec(path)?.[1]
      ?.split(",") as SyncCollection[] | undefined;
    if (local && asked?.every((name) => local!.collections[name]))
      return {
        cursor: local.cursor,
        collections: Object.fromEntries(
          asked.map((name) => [name, local!.collections[name]]),
        ),
      } as T;
    const response = await request(path);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new EntitySyncError(
        response.status,
        typeof body?.error === "string" ? body.error : null,
      );
    }
    const answer = await response.json();
    // The feed no longer reaches the copy: from here on only the server answers.
    if (answer?.reset) local = null;
    return answer as T;
  };
}

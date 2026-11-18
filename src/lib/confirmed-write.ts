"use client";

import type { QueryClient } from "@tanstack/react-query";
import type { SyncWriteResult } from "@/modules/sync/contracts/protocol";
import type { EntityStore } from "./entity-store";
import { currentEntityStore } from "./private-query-client";

/**
 * After the server confirms a write. Screens compute from the synced entities, so the write's own
 * changes are applied; an answer without them (nothing committed, or its entities could not be
 * read) catches up from the feed. Private reads that stay online (report details) are discarded
 * when inactive and refetched when shown, since a write may change what they derive.
 */
export async function confirmWrite(
  client: QueryClient,
  sync: SyncWriteResult | undefined,
  entities: EntityStore | undefined = currentEntityStore(),
) {
  if (sync) entities?.applyWrite(sync);
  else await entities?.catchUp();
  const queryKey = ["private"];
  client.removeQueries({ queryKey, predicate: (query) => !query.isActive() });
  await client.invalidateQueries({ queryKey, refetchType: "active" });
}

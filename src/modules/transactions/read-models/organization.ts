import { entryParts, type EntryDetails, type Rule } from "../domain/ledger";

/** Rules in the order they apply: priority, then name. */
export function rulesInOrder(rules: readonly Rule[]) {
  return [...rules].sort(
    (a, b) => a.priority - b.priority || a.name.localeCompare(b.name),
  );
}

/** How many records each category or tag touches: deleting one in use asks for a replacement. */
export function labelUsage(
  entries: readonly Pick<
    EntryDetails,
    "splits" | "categoryId" | "amount" | "tagIds"
  >[],
) {
  const usage: Record<string, number> = {};
  for (const entry of entries)
    for (const id of new Set([
      ...entryParts(entry).map((part) => part.categoryId),
      ...entry.tagIds,
    ]))
      if (id) usage[id] = (usage[id] ?? 0) + 1;
  return usage;
}

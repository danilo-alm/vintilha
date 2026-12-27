import type { Label } from "./ledger";

type Node = Pick<Label, "id" | "parentId">;
type Parents = ReadonlyMap<string, string | null>;

export const parentsOf = (
  labels: readonly Node[],
): Map<string, string | null> =>
  new Map(labels.map(({ id, parentId }) => [id, parentId]));

/** The category itself plus every descendant. */
export function subtree(categoryId: string, parents: Parents) {
  const result = new Set([categoryId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, parent] of parents)
      if (parent && result.has(parent) && !result.has(id)) {
        result.add(id);
        changed = true;
      }
  }
  return result;
}

/**
 * The category that stands for another in a summary: the group at the top or, when looking at one
 * category, what is directly inside it. What has no category stays without one.
 */
export function categoryGroups(labels: readonly Node[], within?: string) {
  const parents = parentsOf(labels);
  return (categoryId: string | null) => {
    let current = categoryId;
    const seen = new Set<string>();
    while (current && current !== within && !seen.has(current)) {
      seen.add(current);
      const parent = parents.get(current);
      if (!parent || parent === within || !parents.has(parent)) break;
      current = parent;
    }
    return current;
  };
}

/** Categories by name, each followed by what it has inside; `path` and `groups` say where it belongs. */
export function categoriesInOrder<T extends Node & Pick<Label, "name">>(
  categories: readonly T[],
): (T & { path: string; groups: string[] })[] {
  const byId = new Map(categories.map((item) => [item.id, item]));
  const names = (item: T) => {
    const out: string[] = [];
    const seen = new Set<string>();
    let current: T | undefined = item;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      out.unshift(current.name);
      current = byId.get(current.parentId ?? "");
    }
    return out;
  };
  return categories
    .map((item) => ({ item, names: names(item) }))
    .sort((a, b) => {
      for (let i = 0; i < Math.min(a.names.length, b.names.length); i += 1) {
        const order = a.names[i]!.localeCompare(b.names[i]!, "pt-BR");
        if (order) return order;
      }
      return a.names.length - b.names.length;
    })
    .map(({ item, names }) => ({
      ...item,
      path: names.join(" / "),
      groups: names.slice(0, -1),
    }));
}

/** Where only a few fit, the groups come before what is inside them. */
export const groupsFirst = <T extends Pick<Label, "parentId">>(
  categories: readonly T[],
) => [
  ...categories.filter(({ parentId }) => !parentId),
  ...categories.filter(({ parentId }) => parentId),
];

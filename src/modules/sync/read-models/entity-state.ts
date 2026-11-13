import type { SyncCollection } from "../contracts/collections";
import type {
  SyncEntity,
  SyncEntityChange,
  SyncSnapshot,
} from "../contracts/protocol";

/**
 * The client's working copy of the synced collections. The server is the original: an entity
 * only replaces the local one when its version is higher, so applying changes is idempotent and
 * does not depend on their order. Removals are remembered by version, so a late older upsert
 * never brings an entity back.
 */
export interface EntityState {
  /** Last contiguous position of the change feed this copy has; null before any snapshot. */
  cursor: number | null;
  collections: Partial<Record<SyncCollection, ReadonlyMap<string, SyncEntity>>>;
  /** Highest removed version per entity, by collection. */
  removed: Partial<Record<SyncCollection, ReadonlyMap<string, number>>>;
  /** Increments whenever a collection changes, so selectors can be memoized by it. */
  revisions: Partial<Record<SyncCollection, number>>;
}

export const emptyEntityState = (): EntityState => ({
  cursor: null,
  collections: {},
  removed: {},
  revisions: {},
});

const bump = (state: EntityState, collection: SyncCollection) =>
  (state.revisions[collection] ?? 0) + 1;

/**
 * Takes the collections of a snapshot as they are. The cursor goes to the lowest one known: a
 * collection loaded later is newer than the others, and reading the feed from the lower cursor
 * only replays changes the version rule already ignores.
 */
export function hydrate(
  state: EntityState,
  snapshot: SyncSnapshot,
): EntityState {
  const collections = { ...state.collections };
  const revisions = { ...state.revisions };
  const removed = { ...state.removed };
  for (const [name, list] of Object.entries(snapshot.collections) as [
    SyncCollection,
    SyncEntity[],
  ][]) {
    collections[name] = new Map(list.map((entity) => [entity.id, entity]));
    removed[name] = new Map();
    revisions[name] = bump(state, name);
  }
  return {
    cursor:
      state.cursor === null
        ? snapshot.cursor
        : Math.min(state.cursor, snapshot.cursor),
    collections,
    removed,
    revisions,
  };
}

/**
 * Applies changes from a write answer or the feed. Collections not loaded yet are skipped: their
 * snapshot will bring the current state. An upsert without a body (removed since) is skipped too.
 */
export function applyChanges(
  state: EntityState,
  changes: readonly SyncEntityChange[],
): EntityState {
  let next: EntityState | null = null;
  for (const change of changes) {
    const current: EntityState = next ?? state;
    const list = current.collections[change.collection];
    if (!list) continue;
    const local = list.get(change.id);
    const gone = current.removed[change.collection]?.get(change.id) ?? 0;
    if (change.op === "delete") {
      if (gone >= change.version || (local && local.version >= change.version))
        continue;
      const without = new Map(list);
      without.delete(change.id);
      const removed = new Map(current.removed[change.collection] ?? []);
      removed.set(change.id, change.version);
      next = {
        ...current,
        collections: { ...current.collections, [change.collection]: without },
        removed: { ...current.removed, [change.collection]: removed },
        revisions: {
          ...current.revisions,
          [change.collection]: bump(current, change.collection),
        },
      };
      continue;
    }
    const entity = change.entity;
    if (!entity || gone >= entity.version) continue;
    if (local && local.version >= entity.version) continue;
    const updated = new Map(list);
    updated.set(change.id, entity);
    next = {
      ...current,
      collections: { ...current.collections, [change.collection]: updated },
      revisions: {
        ...current.revisions,
        [change.collection]: bump(current, change.collection),
      },
    };
  }
  return next ?? state;
}

/** Moves the cursor after a feed page; the feed is contiguous, so its cursor is safe. */
export function advanceCursor(state: EntityState, cursor: number) {
  return state.cursor === null || cursor > state.cursor
    ? { ...state, cursor }
    : state;
}

/** The entities of a collection as a list, or null while it is not loaded. */
export function entitiesOf<T = SyncEntity>(
  state: EntityState,
  collection: SyncCollection,
): T[] | null {
  const list = state.collections[collection];
  return list ? ([...list.values()] as T[]) : null;
}

import { z } from "zod";
import {
  isSyncCollection,
  type SyncChange,
  type SyncCollection,
} from "./collections";

/** An entity as stored: its readable fields and opened values, with id and version. */
export type SyncEntity = { id: string; version: number } & Record<
  string,
  unknown
>;

/** A change with the current body of the entity on `upsert` (absent on `delete`). */
export type SyncEntityChange = SyncChange & { entity?: SyncEntity };

export interface SyncSnapshot {
  cursor: number;
  collections: Partial<Record<SyncCollection, SyncEntity[]>>;
}
export type SyncChangesPage =
  | { reset: true }
  | {
      reset?: false;
      cursor: number;
      hasMore: boolean;
      changes: SyncEntityChange[];
    };
/** Added to the JSON answer of every write that changed entities. */
export interface SyncWriteResult {
  cursor: number;
  changes: SyncEntityChange[];
}

export const changesPageLimit = { default: 500, max: 1000 } as const;

const cursor = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const snapshotQuerySchema = z.object({
  collections: z
    .string()
    .min(1)
    .transform((value) => value.split(","))
    .pipe(
      z
        .array(z.string().refine(isSyncCollection))
        .min(1)
        .refine((names) => new Set(names).size === names.length)
        .transform((names) => names as SyncCollection[]),
    ),
});

export const changesQuerySchema = z.object({
  since: cursor,
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(changesPageLimit.max)
    .default(changesPageLimit.default),
});

/** Keeps the last change of each entity, in the order of those last changes. */
export function latestPerEntity<C extends SyncChange>(changes: readonly C[]) {
  const latest = new Map<string, C>();
  for (const change of changes) {
    const key = `${change.collection}:${change.id}`;
    latest.delete(key);
    latest.set(key, change);
  }
  return [...latest.values()];
}

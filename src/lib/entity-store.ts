"use client";

import type { SyncCollection } from "@/modules/sync/contracts/collections";
import type {
  SyncChangesPage,
  SyncSnapshot,
  SyncWriteResult,
} from "@/modules/sync/contracts/protocol";
import {
  advanceCursor,
  applyChanges,
  emptyEntityState,
  hydrate,
  type EntityState,
} from "@/modules/sync/read-models/entity-state";

/** A failed sync read, with the status and code the session handling needs. */
export class EntitySyncError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(`Entity sync failed: ${status}`);
  }
}

/** Reads a sync route and returns its JSON; a refusal is an `EntitySyncError`. */
export type SyncReader = <T>(path: string) => Promise<T>;

/** The web's reader: same origin, with the session cookie. */
const readSameOrigin: SyncReader = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new EntitySyncError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<T>;
};

/**
 * Memory-only copy of the tenant's entities for one tab (never persisted in the browser). Screens
 * declare the collections they need; writes apply their own answer at once and the change feed
 * covers everything else: other tabs, other devices and the worker.
 */
export class EntityStore {
  private state: EntityState = emptyEntityState();
  private readonly listeners = new Set<() => void>();
  private readonly pending = new Map<SyncCollection, Promise<void>>();
  private catchingUp: Promise<void> | null = null;
  /** Advances on each clear, so answers requested before it are dropped. */
  private generation = 0;

  constructor(
    private readonly onFailure: (error: EntitySyncError) => void = () => {},
    /** How the server is reached; an app gives its own address and credentials. */
    private readonly read: SyncReader = readSameOrigin,
  ) {}

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private set(next: EntityState, generation = this.generation) {
    if (generation !== this.generation || next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  private failed(error: unknown) {
    if (error instanceof EntitySyncError) this.onFailure(error);
  }

  /** Loads, in one snapshot, the collections not loaded or loading yet. */
  ensure(collections: readonly SyncCollection[]): Promise<void> {
    const missing = collections.filter(
      (name) => !this.state.collections[name] && !this.pending.has(name),
    );
    const waiting = collections
      .map((name) => this.pending.get(name))
      .filter((item): item is Promise<void> => !!item);
    if (missing.length) {
      const generation = this.generation;
      const load = this.read<SyncSnapshot>(
        `/api/sync/snapshot?collections=${missing.join(",")}`,
      )
        .then((snapshot) => this.set(hydrate(this.state, snapshot), generation))
        .catch((error: unknown) => {
          this.failed(error);
          throw error;
        })
        .finally(() => {
          for (const name of missing) this.pending.delete(name);
        });
      for (const name of missing) this.pending.set(name, load);
      waiting.push(load);
    }
    return Promise.all(waiting).then(() => undefined);
  }

  /** The answer of a confirmed write: its entities at once, then the feed for anything else. */
  applyWrite(sync: SyncWriteResult | undefined) {
    if (!sync) return;
    this.set(applyChanges(this.state, sync.changes));
    if (this.state.cursor !== null && sync.cursor > this.state.cursor)
      void this.catchUp();
  }

  /** Reads the feed after the local cursor until it is current; a reset reloads the snapshot. */
  catchUp(): Promise<void> {
    if (this.catchingUp) return this.catchingUp;
    const generation = this.generation;
    const run = async () => {
      for (;;) {
        const cursor = this.state.cursor;
        if (cursor === null || generation !== this.generation) return;
        const page = await this.read<SyncChangesPage>(
          `/api/sync/changes?since=${cursor}`,
        );
        if (page.reset) {
          const loaded = Object.keys(
            this.state.collections,
          ) as SyncCollection[];
          this.state = emptyEntityState();
          await this.ensure(loaded);
          return;
        }
        this.set(
          advanceCursor(applyChanges(this.state, page.changes), page.cursor),
          generation,
        );
        if (!page.hasMore) return;
      }
    };
    this.catchingUp = run()
      .catch((error: unknown) => this.failed(error))
      .finally(() => {
        this.catchingUp = null;
      });
    return this.catchingUp;
  }

  /** Logout, tenant change, expired session or another tab's notice: nothing is kept. */
  clear() {
    this.generation += 1;
    this.state = emptyEntityState();
    this.pending.clear();
    for (const listener of this.listeners) listener();
  }
}

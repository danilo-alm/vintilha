import { ApplicationFailure } from "@/modules/access/application/access";

interface Versioned {
  id: string;
  version: number;
}
/** Test double with the same contract as PostgresStateStore: clone, mutate, bump versions. */
export class MemoryState<S extends { [K in keyof S]: Versioned[] }> {
  constructor(
    private state: S,
    /** Collections that accept removals, as the real store does with tombstones. */
    private readonly softDelete: readonly (keyof S)[] = [],
  ) {}
  async read(): Promise<S> {
    return structuredClone(this.state);
  }
  async change<T>(_context: unknown, change: (state: S) => T): Promise<T> {
    const next = structuredClone(this.state);
    const result = change(next);
    for (const key of Object.keys(next) as (keyof S)[]) {
      const before = new Map(
        (this.state[key] as Versioned[]).map((item) => [item.id, item]),
      );
      const body = (item: Versioned) => {
        const { id, version, ...rest } = item;
        void id;
        void version;
        return JSON.stringify(rest);
      };
      for (const item of next[key] as Versioned[]) {
        const previous = before.get(item.id);
        if (previous && body(previous) === body(item))
          item.version = previous.version;
        else item.version = (previous?.version ?? 0) + 1;
      }
      if (
        !this.softDelete.includes(key) &&
        [...before.keys()].some(
          (id) => !(next[key] as Versioned[]).some((item) => item.id === id),
        )
      )
        throw new ApplicationFailure("invalid");
    }
    this.state = next;
    return result;
  }
}

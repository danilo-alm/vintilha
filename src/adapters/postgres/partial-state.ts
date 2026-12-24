/** A command read something it did not declare. A defect of the declaration, never of the data. */
export class UndeclaredRead extends Error {
  constructor(what: string) {
    super(`Undeclared read: ${what}`);
    this.name = "UndeclaredRead";
  }
}

const searches = new Set([
  "find",
  "findIndex",
  "filter",
  "some",
  "every",
] as const);
const raw = new WeakMap<object, unknown[]>();

/** The array behind a partial one; storage writes from it. */
export function rowsOf<T>(rows: readonly T[]): T[] {
  return (raw.get(rows) as T[] | undefined) ?? (rows as T[]);
}

/**
 * Some rows of a collection, as an array a command can search and add to. Every search first runs
 * on a row that does not exist, which only has the `id` and the fields the loaded rows were chosen
 * by: looking at any other field means the missing rows could matter, and fails. Counting, walking
 * or indexing the list fails too, because the answer would silently leave rows out.
 */
export function partialRows<T extends object>(
  name: string,
  rows: T[],
  fields: Readonly<Record<string, unknown>> = {},
): T[] {
  const known: Record<string, unknown> = { id: "", ...fields };
  const absent = new Proxy(known, {
    get(target, key) {
      if (typeof key === "string" && Object.hasOwn(target, key))
        return target[key];
      throw new UndeclaredRead(`${name}[].${String(key)}`);
    },
  }) as unknown as T;
  const guard = new Proxy(rows, {
    get(target, key) {
      if (key === "push") return (...items: T[]) => target.push(...items);
      if (searches.has(key as "find"))
        return (matches: (item: T, index: number, all: T[]) => boolean) => {
          matches(absent, -1, guard);
          return (target[key as "find"] as (test: typeof matches) => unknown)(
            matches,
          );
        };
      throw new UndeclaredRead(`${name}.${String(key)}`);
    },
    set(_, key) {
      throw new UndeclaredRead(`${name}.${String(key)}`);
    },
  });
  raw.set(guard, rows);
  return guard;
}

/** A state with only the declared collections; reading or replacing another one fails. */
export function partialState<S extends object>(
  name: string,
  declared: Partial<S>,
): S {
  return new Proxy(declared, {
    get(target, key) {
      if (Object.hasOwn(target, key)) return target[key as keyof S];
      throw new UndeclaredRead(`${name}.${String(key)}`);
    },
    set(target, key, value) {
      if (!Object.hasOwn(target, key))
        throw new UndeclaredRead(`${name}.${String(key)}`);
      target[key as keyof S] = value;
      return true;
    },
  }) as S;
}

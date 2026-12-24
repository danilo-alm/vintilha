import type { AccessContext } from "@/modules/access/application/access";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";

/**
 * Keeps the answers of `methods` for the life of this object, which belongs to one execution of
 * one task. Any other call drops them, so nothing is read from before a write. Failures are not
 * kept. Readers share the answer and must not change it.
 */
export function readOnce<R extends object>(
  repository: R,
  methods: readonly (keyof R & string)[],
): R {
  const answers = new Map<string, Promise<unknown>>();
  return new Proxy(repository, {
    get(target, property) {
      const original: unknown = Reflect.get(target, property, target);
      if (typeof original !== "function") return original;
      return (...args: unknown[]) => {
        if (!(methods as readonly PropertyKey[]).includes(property)) {
          answers.clear();
          return original.apply(target, args);
        }
        const [{ tenantId, actorId }, ...rest] = args as [
          AccessContext,
          ...unknown[],
        ];
        const key = JSON.stringify([property, tenantId, actorId, rest]);
        const kept = answers.get(key);
        if (kept) return kept;
        const answer = original.apply(target, args) as Promise<unknown>;
        answers.set(key, answer);
        answer.catch(() => {
          if (answers.get(key) === answer) answers.delete(key);
        });
        return answer;
      };
    },
  });
}

/** The ledger, read whole a single time: who does not ask for the imports receives none. */
export function readLedgerOnce<R extends LedgerRepository>(repository: R): R {
  const once = readOnce<LedgerRepository>(repository, ["readLedger"]);
  return new Proxy(repository, {
    get(target, property) {
      if (property !== "readLedger") {
        const value: unknown = Reflect.get(once, property);
        return value;
      }
      const readLedger: LedgerRepository["readLedger"] = async (
        context,
        range,
        include,
      ) => {
        if (range) return target.readLedger(context, range, include);
        const state = await once.readLedger(context, undefined, ["imports"]);
        return include?.includes("imports") ? state : { ...state, imports: [] };
      };
      return readLedger;
    },
  });
}

"use client";

import { useState } from "react";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import { useEntityStore } from "@/lib/private-query-client";

/**
 * The answers of a form of one screen. Only what the person changed is kept, while the tab lives:
 * closing by accident loses nothing, and saving later does not undo what changed meanwhile.
 */
export function useFormDraft<V extends object>(name: string, base: V) {
  const store = useEntityStore();
  const key = `form:${name}`;
  const [changed, setChanged] = useState<Partial<V>>(
    () => readDraft<Partial<V>>(store, key) ?? {},
  );
  return {
    values: { ...base, ...changed } as V,
    change(patch: Partial<V>) {
      const next = { ...changed, ...patch };
      setChanged(next);
      keepDraft(store, key, next);
    },
    /** It was saved: there is nothing left to keep. */
    finish: () => dropDraft(store, key),
  };
}

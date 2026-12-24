"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/lib/use-hydrated";
import { useMutation } from "@/modules/transactions/components/mutation";

/**
 * Saves the data of one record line by line, always over the newest version known: the one the
 * page has or the one the last line saved, so two changes in a row never conflict with each other.
 */
export function useRecordEdit<R extends { version: number }>(
  record: R,
  url: string,
  /** Name of the record in the answer of the server. */
  key: string,
) {
  const router = useRouter();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const [saved, setSaved] = useState<R | null>(null);
  const [answer, setAnswer] = useState<unknown>(null);
  const current = saved && saved.version > record.version ? saved : record;
  return {
    current,
    /** The last change was accepted, and nothing is on its way. */
    confirmed: !!saved && !pending && !error,
    /** What the server said about the last change. */
    answer,
    pending: !ready || pending,
    error,
    async save(details: object, extra?: object) {
      const result = await send(url, "PATCH", {
        action: "edit",
        version: current.version,
        details,
        ...extra,
      });
      if (!result) return false;
      setAnswer(result);
      setSaved({ ...current, ...result[key] });
      router.refresh();
      return true;
    },
  };
}

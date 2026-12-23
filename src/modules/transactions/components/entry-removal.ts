"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { notify } from "@/lib/notify";
import { useMutation } from "./mutation";

/**
 * Removes an entry and confirms it with a real way back: Undo asks the server to restore the same
 * record, and says so when something took its place meanwhile.
 */
export function useEntryRemoval() {
  const x = useTranslations("LedgerExtras");
  const shared = useTranslations("Shared");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const remove = async (
    entry: { id: string; version: number },
    confirmReconciled = false,
  ) => {
    const { id, version } = entry;
    const removed = await send(`/api/ledger/entries/${id}`, "DELETE", {
      version,
      ...(confirmReconciled ? { confirmReconciled } : {}),
    });
    if (!removed) return false;
    notify(x("deleted"), {
      label: shared("undo"),
      run: async () => {
        const restored = await send(
          `/api/ledger/entries/${id}/restore`,
          "POST",
          { version },
        );
        if (!restored) return false;
        notify(x("restored"));
        router.refresh();
        return true;
      },
    });
    return true;
  };
  return { pending, error, remove };
}

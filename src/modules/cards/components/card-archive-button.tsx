"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { Card } from "../domain/card";

/** Archiving confirms with a way back; an archived card has the restoration as its main action. */
export function CardArchiveButton({
  id,
  version,
  archived,
}: {
  id: string;
  version: number;
  archived: boolean;
}) {
  const t = useTranslations("Cards");
  const shared = useTranslations("Shared");
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const change = async (version: number, archived: boolean) => {
    const answer = await send(`/api/cards/${id}`, "PATCH", {
      action: "archive",
      version,
      archived,
    });
    return (answer?.card ?? null) as Pick<Card, "version" | "archived"> | null;
  };
  return (
    <div>
      <Button
        variant={archived ? "default" : "text"}
        size={archived ? "default" : "sm"}
        disabled={!ready || pending}
        aria-busy={pending}
        aria-label={pending ? undefined : t(archived ? "restore" : "archive")}
        onClick={async () => {
          const changed = await change(version, !archived);
          if (!changed) return;
          if (changed.archived)
            notify(t("archivedNotice"), {
              label: shared("undo"),
              run: async () => (await change(changed.version, false)) !== null,
            });
          else notify(t("restoredNotice"));
        }}
      >
        {t(pending ? "saving" : archived ? "restore" : "archiveShort")}
      </Button>
      <MutationError error={error} reviewHref={`/app/cards/${id}`} />
    </div>
  );
}

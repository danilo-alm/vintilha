"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useEntryRemoval } from "./entry-removal";
import { MutationError } from "./mutation";

export function EntryDelete({
  id,
  version,
  reconciled,
  merged,
  backHref,
}: {
  id: string;
  version: number;
  reconciled: boolean;
  merged: boolean;
  backHref: string;
}) {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { remove, error } = useEntryRemoval();
  return (
    <ConfirmDialog
      title={x("deleteTitle")}
      description={x("deleteNote")}
      confirmLabel={x(reconciled ? "deleteReconciledConfirm" : "deleteConfirm")}
      variant="danger"
      triggerLabel={x("delete")}
      triggerVariant="danger-soft"
      triggerCompact
      triggerIcon={<Trash2 aria-hidden="true" />}
      error={<MutationError error={error} reviewHref={backHref} />}
      onConfirm={() => remove({ id, version }, reconciled)}
      onComplete={() => {
        router.push(backHref);
        router.refresh();
      }}
    >
      {(reconciled || merged) && (
        <ul className="space-y-1.5 text-[13px] leading-5">
          {reconciled && <li>{x("deleteReconciledNote")}</li>}
          {merged && <li>{x("deleteMergedNote")}</li>}
        </ul>
      )}
    </ConfirmDialog>
  );
}

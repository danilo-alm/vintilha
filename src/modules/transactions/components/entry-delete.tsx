"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MutationError, useMutation } from "./mutation";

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
  const { send, error } = useMutation();
  return (
    <ConfirmDialog
      title={x("deleteTitle")}
      description={x("deleteNote")}
      confirmLabel={x(reconciled ? "deleteReconciledConfirm" : "deleteConfirm")}
      variant="danger"
      triggerLabel={x("delete")}
      triggerIcon={<Trash2 aria-hidden="true" />}
      error={<MutationError error={error} reviewHref={backHref} />}
      onConfirm={async () =>
        (await send(`/api/ledger/entries/${id}`, "DELETE", {
          version,
          ...(reconciled ? { confirmReconciled: true } : {}),
        })) ?? false
      }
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

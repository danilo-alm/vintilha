"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, LockOpen, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Closing protects the records of the period; the dialog says so before it happens. */
export function CloseReconciliation({
  id,
  version,
  disabled,
  count,
}: {
  id: string;
  version: number;
  disabled: boolean;
  count: number;
}) {
  const t = useTranslations("Reconciliation");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t("closeTitle")}
      description={t("closeNote", { count })}
      confirmLabel={t("close")}
      triggerLabel={t("close")}
      triggerVariant="default"
      triggerIcon={<Lock aria-hidden="true" />}
      triggerDisabled={disabled}
      error={
        error ? (
          <MutationError
            error={error}
            reviewHref={`/app/reconciliation/${id}`}
          />
        ) : undefined
      }
      onConfirm={async () =>
        (await send(`/api/reconciliations/${id}/close`, "POST", { version })) ??
        false
      }
      onComplete={() => router.refresh()}
    />
  );
}

export function ReopenReconciliation({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const t = useTranslations("Reconciliation");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t("reopenTitle")}
      description={t("reopenNote")}
      confirmLabel={t("reopen")}
      triggerLabel={t("reopen")}
      triggerSize="sm"
      triggerIcon={<LockOpen aria-hidden="true" />}
      error={
        error ? (
          <MutationError
            error={error}
            reviewHref={`/app/reconciliation/${id}`}
          />
        ) : undefined
      }
      onConfirm={async () =>
        (await send(`/api/reconciliations/${id}/reopen`, "POST", {
          version,
        })) ?? false
      }
      onComplete={() => router.refresh()}
    />
  );
}

/** Only an open conference can be discarded; movements are not touched. */
export function DeleteReconciliation({ id }: { id: string }) {
  const t = useTranslations("Reconciliation");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t("deleteTitle")}
      description={t("deleteNote")}
      confirmLabel={t("delete")}
      variant="danger"
      triggerLabel={t("delete")}
      triggerVariant="ghost"
      triggerSize="sm"
      triggerIcon={<Trash2 aria-hidden="true" />}
      error={
        error ? (
          <MutationError error={error} reviewHref="/app/reconciliation" />
        ) : undefined
      }
      onConfirm={async () =>
        (await send(`/api/reconciliations/${id}`, "DELETE", {})) ?? false
      }
      // No refresh: this page no longer exists, and the list is fetched fresh on arrival.
      onComplete={() => router.push("/app/reconciliation")}
    />
  );
}

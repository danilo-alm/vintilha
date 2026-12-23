"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Deletes an operation or event from the asset's page after confirming what gets recalculated. */
export function DeleteRecord({
  endpoint,
  title,
  description,
  triggerLabel,
  confirmLabel,
  conflictMessage,
  reviewHref,
}: {
  endpoint: string;
  title: string;
  description: string;
  triggerLabel: string;
  confirmLabel: string;
  conflictMessage?: string;
  reviewHref: string;
}) {
  const shared = useTranslations("Shared");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      variant="danger"
      triggerLabel={triggerLabel}
      triggerVariant="ghost"
      triggerSize="sm"
      triggerIcon={<Trash2 aria-hidden="true" />}
      onConfirm={async () => (await send(endpoint, "DELETE", {})) ?? false}
      doneMessage={shared("deleted")}
      onComplete={() => router.refresh()}
      error={
        error ? (
          <MutationError
            error={error}
            reviewHref={reviewHref}
            message={error === "conflict" ? conflictMessage : null}
          />
        ) : undefined
      }
    />
  );
}

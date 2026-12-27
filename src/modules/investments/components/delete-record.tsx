"use client";
import { useEffect, useEffectEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Runs once this content is gone from the screen. */
function OnGone({ run }: { run: () => void }) {
  const gone = useEffectEvent(run);
  useEffect(() => () => gone(), []);
  return null;
}

/**
 * Deletes an operation or event after confirming what gets recalculated. Inside the details of the
 * record, they close too, but only after the confirmation: each dialog restores the page it found,
 * so the inner one has to leave first.
 */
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
  const details = useFormDialog();
  const deleted = useRef(false);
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
      onComplete={() => {
        deleted.current = true;
        router.refresh();
      }}
      error={
        error ? (
          <MutationError
            error={error}
            reviewHref={reviewHref}
            message={error === "conflict" ? conflictMessage : null}
          />
        ) : undefined
      }
    >
      <OnGone
        run={() => {
          if (deleted.current) details?.close();
        }}
      />
    </ConfirmDialog>
  );
}

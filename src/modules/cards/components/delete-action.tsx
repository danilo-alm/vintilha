"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Confirmed removal. A 409 explains itself through `conflictMessage` instead of a generic error. */
export function DeleteAction({
  url,
  body = {},
  title,
  description,
  triggerLabel,
  confirmLabel,
  conflictMessage,
  redirectTo,
  reviewHref,
  triggerVariant = "outline",
  triggerCompact,
  triggerSize,
}: {
  url: string;
  body?: unknown;
  title: string;
  description: string;
  triggerLabel: string;
  confirmLabel: string;
  conflictMessage: string;
  redirectTo?: string;
  reviewHref: string;
  triggerVariant?: "outline" | "ghost" | "danger-soft";
  /** On a phone, only its icon. */
  triggerCompact?: boolean;
  triggerSize?: "sm" | "default";
}) {
  const router = useRouter();
  const shared = useTranslations("Shared");
  const { error, send } = useMutation();
  const [failed, setFailed] = useState(false);
  return (
    <ConfirmDialog
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      variant="danger"
      triggerLabel={triggerLabel}
      triggerVariant={triggerVariant}
      triggerSize={triggerSize}
      triggerCompact={triggerCompact}
      triggerIcon={<Trash2 aria-hidden="true" />}
      onOpenChange={() => setFailed(false)}
      onConfirm={async () => {
        const result = await send(url, "DELETE", body);
        setFailed(!result);
        return result ?? false;
      }}
      doneMessage={shared("deleted")}
      onComplete={() => {
        if (redirectTo) router.push(redirectTo);
        router.refresh();
      }}
      error={
        failed && error ? (
          error === "conflict" ? (
            <Notice tone="danger" role="alert">
              {conflictMessage}
            </Notice>
          ) : (
            <MutationError error={error} reviewHref={reviewHref} />
          )
        ) : undefined
      }
    />
  );
}

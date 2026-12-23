"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

export function DeleteSplit({
  id,
  kind = "split",
}: {
  id: string;
  kind?: "split" | "obligation";
}) {
  const shared = useTranslations("Shared");
  const t = useTranslations("Sharing");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t(kind === "obligation" ? "deleteObligationTitle" : "deleteTitle")}
      description={t(
        kind === "obligation" ? "deleteObligationNote" : "deleteNote",
      )}
      confirmLabel={t(kind === "obligation" ? "deleteObligation" : "delete")}
      variant="danger"
      triggerLabel={t(kind === "obligation" ? "deleteObligation" : "delete")}
      triggerVariant="ghost"
      triggerSize="sm"
      error={
        error ? (
          <MutationError error={error} reviewHref="/app/sharing" />
        ) : undefined
      }
      onConfirm={async () =>
        (await send(`/api/sharing/${id}`, "DELETE", {})) ?? false
      }
      doneMessage={shared("deleted")}
      onComplete={() => {
        router.push("/app/sharing");
        router.refresh();
      }}
    />
  );
}

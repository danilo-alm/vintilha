"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

export function RateDelete({
  id,
  label,
}: {
  id: string;
  /** Names which rate this is, for the button's accessible name. */
  label: string;
}) {
  const shared = useTranslations("Shared");
  const t = useTranslations("Exchange");
  const router = useRouter();
  const { error, send } = useMutation();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={trigger}
        size="icon"
        variant="ghost"
        aria-label={label}
        aria-haspopup="dialog"
        title={label}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={trigger}
        title={label}
        description={t("deleteNote")}
        confirmLabel={t("delete")}
        variant="danger"
        error={error ? <MutationError error={error} /> : undefined}
        onConfirm={async () =>
          (await send(`/api/ledger/rates/${id}`, "DELETE", {})) ?? false
        }
        doneMessage={shared("deleted")}
        onComplete={() => router.refresh()}
      />
    </>
  );
}

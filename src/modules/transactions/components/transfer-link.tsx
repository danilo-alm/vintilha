"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link2, Unlink } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MutationError, useMutation } from "./mutation";

/** Associates the two ends. The inflow leaves the list, so the page follows the surviving record. */
export function TransferLinkAction({
  outflowId,
  outflowVersion,
  inflowId,
  inflowVersion,
  returnQuery,
}: {
  outflowId: string;
  outflowVersion: number;
  inflowId: string;
  inflowVersion: number;
  returnQuery: string;
}) {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { send, error } = useMutation();
  return (
    <ConfirmDialog<{ entry: { id: string } }>
      title={x("transferLinkTitle")}
      description={x("transferLinkConfirmNote")}
      confirmLabel={x("transferLinkConfirm")}
      triggerLabel={x("transferLink")}
      triggerIcon={<Link2 aria-hidden="true" />}
      triggerSize="sm"
      error={<MutationError error={error} />}
      onConfirm={async () =>
        (await send("/api/ledger/transfers", "POST", {
          outflowId,
          inflowId,
          outflowVersion,
          inflowVersion,
        })) ?? false
      }
      onComplete={(result) => {
        router.replace(
          `/app/transactions/${result.entry.id}${returnQuery ? `?${returnQuery}` : ""}`,
        );
        router.refresh();
      }}
    />
  );
}

export function TransferUnlinkAction({ id }: { id: string }) {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { send, error } = useMutation();
  return (
    <ConfirmDialog
      title={x("transferUnlinkTitle")}
      description={x("transferUnlinkNote")}
      confirmLabel={x("transferUnlinkConfirm")}
      triggerLabel={x("transferUnlink")}
      triggerIcon={<Unlink aria-hidden="true" />}
      triggerSize="sm"
      error={<MutationError error={error} />}
      onConfirm={async () =>
        (await send(`/api/ledger/transfers/${id}`, "DELETE", {})) ?? false
      }
      onComplete={() => router.refresh()}
    />
  );
}

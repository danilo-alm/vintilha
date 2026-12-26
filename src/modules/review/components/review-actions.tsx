"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { TransactionsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useEntryRemoval } from "@/modules/transactions/components/entry-removal";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";

/** Closes the hypothesis until the underlying data changes. Nothing else is touched. */
export function DismissButton({
  itemKey,
  signature,
  label,
}: {
  itemKey: string;
  signature: string;
  label: string;
}) {
  const router = useRouter();
  const { pending, error, send } = useMutation();
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-busy={pending}
        disabled={pending}
        onClick={async () => {
          if (
            await send("/api/review/dismiss", "POST", {
              key: itemKey,
              signature,
            })
          )
            router.refresh();
        }}
      >
        {label}
      </Button>
      {error && (
        <div className="w-full">
          <MutationError error={error} reviewHref="/app/review" />
        </div>
      )}
    </>
  );
}

/** The marked copy leaves with one click, since the confirmation carries the way back. */
export function DuplicateActions({
  itemKey,
  signature,
  count,
  copy,
  describedBy,
}: {
  itemKey: string;
  signature: string;
  count: number;
  /** Null when no entry can be told as the copy: only keeping them is offered. */
  copy: { id: string; version: number } | null;
  /** The row that will be removed. */
  describedBy: string;
}) {
  const t = useTranslations("Review");
  const router = useRouter();
  const { pending, error, remove } = useEntryRemoval();
  return (
    <div className="action-row flex flex-wrap items-center justify-end gap-2">
      <DismissButton
        itemKey={itemKey}
        signature={signature}
        label={t("duplicateKeep", { count })}
      />
      {copy && (
        <Button
          size="sm"
          aria-busy={pending}
          aria-describedby={describedBy}
          disabled={pending}
          onClick={async () => {
            if (await remove(copy)) router.refresh();
          }}
        >
          <Trash2 aria-hidden="true" />
          {t(pending ? "duplicateDeleting" : "duplicateDelete")}
        </Button>
      )}
      {error && (
        <div className="w-full">
          <MutationError error={error} reviewHref="/app/review" />
        </div>
      )}
    </div>
  );
}

export function TransferActions({
  itemKey,
  signature,
  outflow,
  inflow,
}: {
  itemKey: string;
  signature: string;
  outflow: { id: string; version: number };
  inflow: { id: string; version: number };
}) {
  const t = useTranslations("Review");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  return (
    <div className="action-row flex flex-wrap items-center justify-end gap-2">
      <DismissButton
        itemKey={itemKey}
        signature={signature}
        label={t("transferDismiss")}
      />
      <Button
        size="sm"
        aria-busy={pending}
        disabled={pending}
        onClick={async () => {
          if (
            await send("/api/ledger/transfers", "POST", {
              outflowId: outflow.id,
              inflowId: inflow.id,
              outflowVersion: outflow.version,
              inflowVersion: inflow.version,
            })
          )
            router.refresh();
        }}
      >
        <TransactionsIcon aria-hidden="true" />
        {t(pending ? "transferLinking" : "transferLink")}
      </Button>
      {error && (
        <div className="w-full">
          <MutationError error={error} reviewHref="/app/review" />
        </div>
      )}
    </div>
  );
}

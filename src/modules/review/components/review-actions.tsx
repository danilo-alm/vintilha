"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
    <div className="flex flex-wrap items-center justify-end gap-2">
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
        <ArrowLeftRight aria-hidden="true" />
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

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  FormDialog,
  FormDialogCancel,
  useFormDialog,
} from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat, StatGrid } from "@/components/ui/stat";
import { useHydrated } from "@/lib/use-hydrated";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";

interface Preview {
  difference: string;
  direction: "in" | "out";
  amount: string;
  balanceBefore: string | null;
  balanceAfter: string;
  date: string;
  pendingCount: number;
}

/** The form only mounts while the dialog is open, so the preview always reflects the current data. */
function AdjustForm({
  id,
  version,
  currency,
  dateLabel,
}: {
  id: string;
  version: number;
  currency: string;
  dateLabel: string;
}) {
  const t = useTranslations("Reconciliation");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [justification, setJustification] = useState("");
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  async function save(justification: string) {
    return (
      (await send(`/api/reconciliations/${id}/adjust`, "POST", {
        version,
        justification,
      })) ?? false
    );
  }
  function finish() {
    dialog?.complete(t("adjustSaved"));
    router.refresh();
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/reconciliations/${id}/adjust`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        setPreview(((await response.json()) as { preview: Preview }).preview);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id]);
  if (failed)
    return (
      <div className="space-y-3.5">
        <Notice tone="danger" role="alert">
          {t("previewFailed")}
        </Notice>
        <div className="flex justify-end">
          <FormDialogCancel />
        </div>
      </div>
    );
  if (!preview)
    return (
      <div role="status" aria-label={t("previewLoading")} className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  return (
    <>
      <form
        noValidate
        className="space-y-3.5"
        onSubmit={async (event) => {
          event.preventDefault();
          const text = justification.trim();
          if (justification.length > 300) return;
          if (!text) {
            setConfirmEmpty(true);
            return;
          }
          if (await save(text)) finish();
        }}
      >
        <fieldset disabled={!ready || pending} className="space-y-3.5">
          <legend className="sr-only">{t("adjust")}</legend>
          <Notice tone="warning" role="note" title={t("adjustWarningTitle")}>
            {t("adjustWarning")}
          </Notice>
          <div className="rounded-lg bg-subtle p-3">
            <StatGrid className="grid-cols-2">
              <Stat
                label={t(preview.direction === "in" ? "adjustIn" : "adjustOut")}
              >
                <MoneyValue
                  className="whitespace-normal!"
                  value={preview.amount}
                  currency={currency}
                />
              </Stat>
              <Stat label={t("adjustDate")}>{dateLabel}</Stat>
              <div className="col-span-2 min-w-0">
                <dt className="text-xs leading-4 text-muted-foreground">
                  {t("adjustImpact")}
                </dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] leading-5 font-medium">
                  <MoneyValue
                    className="whitespace-normal!"
                    value={preview.balanceBefore}
                    currency={currency}
                  />
                  <ArrowRight
                    aria-label={t("adjustTo")}
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <MoneyValue
                    className="whitespace-normal!"
                    value={preview.balanceAfter}
                    currency={currency}
                  />
                </dd>
              </div>
            </StatGrid>
          </div>
          {preview.pendingCount > 0 && (
            <p className="text-xs leading-4 text-muted-foreground">
              {t("adjustPending", { count: preview.pendingCount })}
            </p>
          )}
          <Field
            id="adjust-justification"
            label={t("justification")}
            hint={t("justificationCount", {
              current: justification.length,
              max: 300,
            })}
          >
            <Textarea
              rows={3}
              maxLength={300}
              value={justification}

              onChange={(event) => setJustification(event.target.value)}
              className="h-24"
            />
          </Field>
          <MutationError
            error={error}
            reviewHref={`/app/reconciliation/${id}`}
          />
          <div className="action-row flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
            <FormDialogCancel />
            <Button type="submit" aria-busy={pending}>
              {t(pending ? "adjustSaving" : "adjustConfirm")}
            </Button>
          </div>
        </fieldset>
      </form>
      <ConfirmDialog
        open={confirmEmpty}
        onOpenChange={setConfirmEmpty}
        title={t("emptyJustificationTitle")}
        description={t("emptyJustificationDescription")}
        confirmLabel={t("emptyJustificationConfirm")}
        pending={pending}
        error={
          <MutationError
            error={error}
            reviewHref={`/app/reconciliation/${id}`}
          />
        }
        onConfirm={() => save("")}
        onComplete={finish}
      />
    </>
  );
}

export function AdjustDialog(props: {
  id: string;
  version: number;
  currency: string;
  dateLabel: string;
}) {
  const t = useTranslations("Reconciliation");
  return (
    <FormDialog
      title={t("adjust")}
      triggerLabel={t("adjust")}
      triggerVariant="outline"
      triggerIcon="none"
    >
      <AdjustForm {...props} />
    </FormDialog>
  );
}

"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Link2,
  Link2Off,
  MoreHorizontal,
  PencilLine,
  Undo2,
  X,
} from "lucide-react";
import { ResourceForm, normalizeMoney } from "@/components/forms/resource-form";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Dropdown, MenuItem } from "@/components/ui/dropdown";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { formatMoney } from "@/lib/format-money";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { MenuDialog } from "./menu-dialog";

export interface OccurrenceCandidate {
  id: string;
  dateLabel: string;
  amount: string;
  description: string;
}

/**
 * One next step per occurrence: register the payment. Linking an existing movement stays visible
 * only when there is a candidate, since paying then would duplicate it; the rest lives in the menu.
 */
export function OccurrenceActions({
  recurrenceId,
  version,
  name,
  kind,
  date,
  dateLabel,
  effectiveDate,
  today,
  amount,
  amountType,
  accountId,
  accounts,
  status,
  entryId,
  overridden,
  candidates,
}: {
  recurrenceId: string;
  version: number;
  name: string;
  kind: "income" | "expense";
  date: string;
  dateLabel: string;
  effectiveDate: string;
  today: string;
  amount: string;
  amountType: "fixed" | "estimated";
  accountId: string;
  /** Payments are recorded in BRL, so only BRL accounts are offered. */
  accounts: { id: string; nickname: string }[];
  status: string;
  entryId: string | null;
  overridden: boolean;
  candidates: OccurrenceCandidate[];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const locale = useLocale();
  const { hidden } = useFinancialPrivacy();
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const root = useRef<HTMLDivElement>(null);
  const fallback = useRef<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<"link" | "override" | null>(null);
  const endpoint = `/api/planning/recurrences/${recurrenceId}`;
  const review = "/app/planning/agenda";
  const run = async (body: unknown) => {
    if (await send(endpoint, "PATCH", body)) router.refresh();
  };
  const candidateLabel = (candidate: OccurrenceCandidate) =>
    t("linkTo", {
      label: [
        candidate.dateLabel,
        candidate.description,
        // A native option cannot be masked, so the amount leaves it while values are hidden.
        ...(hidden ? [] : [formatMoney(candidate.amount, locale)]),
      ].join(" · "),
    });
  const linkForm = candidates.length > 0 && (
    <ResourceForm
      id={`link-${recurrenceId}-${date}`}
      fields={[
        {
          name: "entryId",
          label: t("linkEntry"),
          type: "select",
          wide: true,
          options: candidates.map((candidate) => ({
            value: candidate.id,
            label: candidateLabel(candidate),
          })),
        },
      ]}
      initial={{ entryId: candidates[0]!.id }}
      endpoint={endpoint}
      method="PATCH"
      build={(v) => ({
        action: "link",
        version,
        date,
        entryId: v.entryId,
      })}
      submitLabel={t("linkEntry")}
      savingLabel={t("saving")}
      savedLabel={t("saved")}
      invalidLabel={t("invalidField")}
      reviewHref={review}
    />
  );
  const paid = x(kind === "income" ? "markReceived" : "markPaid");
  return (
    <div ref={root} className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {status === "expected" && accounts.length > 0 && (
        <FormDialog
          title={`${paid}: ${name}`}
          description={x("payNote", { date: dateLabel })}
          triggerLabel={paid}
          triggerVariant="soft"
          triggerSize="sm"
          triggerIcon="none"
        >
          {candidates.length > 0 && (
            <Notice tone="warning" role="note" className="mb-1">
              {x("payCandidates")}
            </Notice>
          )}
          <ResourceForm
            id={`pay-${recurrenceId}-${date}`}
            fields={[
              {
                name: "paidOn",
                label: x(kind === "income" ? "receivedOn" : "paidOn"),
                type: "date",
              },
              {
                name: "amount",
                label: t("amount"),
                type: "money",
                hint:
                  amountType === "estimated" ? x("payEstimated") : undefined,
              },
              {
                name: "accountId",
                label: t("account"),
                type: "select",
                wide: true,
                options: accounts.map((account) => ({
                  value: account.id,
                  label: account.nickname,
                })),
              },
            ]}
            initial={{
              // A future bill paid in advance left the account today, not on its due date.
              paidOn: effectiveDate <= today ? effectiveDate : today,
              amount,
              accountId: accounts.some((account) => account.id === accountId)
                ? accountId
                : accounts[0]!.id,
            }}
            endpoint={`${endpoint}/pay`}
            method="POST"
            build={(v, requestId) => ({
              requestId,
              date,
              paidOn: v.paidOn,
              amount: normalizeMoney(String(v.amount)),
              accountId: v.accountId,
            })}
            submitLabel={paid}
            savingLabel={t("saving")}
            savedLabel={t("saved")}
            invalidLabel={t("invalidField")}
            reviewHref={review}
          />
        </FormDialog>
      )}
      {status === "expected" && candidates.length > 0 && (
        <FormDialog
          title={t("linkEntry")}
          triggerLabel={t("linkEntry")}
          triggerVariant="ghost"
          triggerIcon="none"
        >
          {linkForm}
        </FormDialog>
      )}
      {status === "expected" && (
        <Dropdown
          label={x("moreActions", { name })}
          trigger={<MoreHorizontal aria-hidden="true" className="size-4" />}
        >
          {(close) => (
            <>
              <MenuItem
                icon={<PencilLine className="size-4" />}
                onSelect={() => {
                  fallback.current = root.current?.querySelector(
                    "button[aria-haspopup=menu]",
                  ) as HTMLElement | null;
                  close();
                  setDialog("override");
                }}
              >
                {t("changeAmount")}
              </MenuItem>
              {overridden && (
                <MenuItem
                  icon={<Undo2 className="size-4" />}
                  onSelect={() => {
                    close();
                    void run({ action: "restoreOccurrence", version, date });
                  }}
                >
                  {t("restoreAmount")}
                </MenuItem>
              )}
              <MenuItem
                icon={<X className="size-4" />}
                disabled={pending}
                onSelect={() => {
                  close();
                  void run({ action: "skip", version, date });
                }}
              >
                {t("skip")}
              </MenuItem>
            </>
          )}
        </Dropdown>
      )}
      {status === "skipped" && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            void run({ action: "restoreOccurrence", version, date })
          }
          className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
        >
          <Undo2 aria-hidden="true" className="size-3" />
          {t("restoreOccurrence")}
        </button>
      )}
      {status === "realized" && entryId && (
        <>
          <Link
            href={`/app/transactions/${entryId}`}
            className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
          >
            <Link2 aria-hidden="true" className="size-3" />
            {x("openEntry")}
          </Link>
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={() => void run({ action: "unlink", version, date })}
            className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-60 pointer-fine:min-h-6"
          >
            <Link2Off aria-hidden="true" className="size-3" />
            {t("unlink")}
          </button>
        </>
      )}
      {dialog === "override" && (
        <MenuDialog
          title={`${t("changeAmount")}: ${name}`}
          fallbackFocus={fallback}
          onClose={() => setDialog(null)}
        >
          <ResourceForm
            id={`override-${recurrenceId}-${date}`}
            fields={[{ name: "amount", label: t("amount"), type: "money" }]}
            initial={{ amount }}
            endpoint={endpoint}
            method="PATCH"
            build={(v) => ({
              action: "override",
              version,
              date,
              amount: normalizeMoney(String(v.amount)),
            })}
            submitLabel={t("applyAmount")}
            savingLabel={t("saving")}
            savedLabel={t("saved")}
            invalidLabel={t("invalidField")}
            reviewHref={review}
          />
        </MenuDialog>
      )}
      {error && (
        <div className="basis-full">
          <MutationError error={error} reviewHref={review} />
        </div>
      )}
    </div>
  );
}

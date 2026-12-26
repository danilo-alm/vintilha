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
import { formatMoney } from "@/lib/format-money";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { PayAccount } from "@/modules/cards/components/pay-accounts";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import { MenuDialog } from "./menu-dialog";
import { PayOccurrence } from "./pay-occurrence";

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
  icon,
  date,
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
  /** Of its category. */
  icon: LabelIconKey | "uncategorized";
  date: string;
  effectiveDate: string;
  today: string;
  amount: string;
  amountType: "fixed" | "estimated";
  accountId: string;
  /** Payments are recorded in BRL, so only BRL accounts are offered. */
  accounts: readonly PayAccount[];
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
    <div ref={root} className="flex flex-wrap items-center gap-y-1">
      {status === "expected" && accounts.length > 0 && (
        <FormDialog
          title={paid}
          triggerLabel={paid}
          triggerVariant="soft"
          triggerSize="sm"
          triggerIcon="none"
        >
          <PayOccurrence
            recurrenceId={recurrenceId}
            name={name}
            icon={icon}
            kind={kind}
            date={date}
            effectiveDate={effectiveDate}
            today={today}
            amount={amount}
            estimated={amountType === "estimated"}
            accountId={accountId}
            accounts={accounts}
            candidates={candidates.length > 0}
          />
        </FormDialog>
      )}
      {status === "expected" && candidates.length > 0 && (
        <div className="-mx-1">
          {" "}
          <FormDialog
            title={t("linkEntry")}
            triggerLabel={x("link")}
            triggerVariant="text"
            triggerSize="sm"
            triggerIcon="none"
          >
            {linkForm}
          </FormDialog>
        </div>
      )}
      {status === "expected" && (
        <div className="-me-2">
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
        </div>
      )}
      {status === "skipped" && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            void run({ action: "restoreOccurrence", version, date })
          }
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline pointer-fine:min-h-6"
        >
          <Undo2 aria-hidden="true" className="size-3" />
          {t("restoreOccurrence")}
        </button>
      )}
      {status === "realized" && entryId && (
        <>
          <Link
            href={`/app/transactions/${entryId}`}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline pointer-fine:min-h-6"
          >
            <Link2 aria-hidden="true" className="size-3" />
            {x("openEntry")}
          </Link>
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={() => void run({ action: "unlink", version, date })}
            className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline disabled:opacity-60 pointer-fine:min-h-6"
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

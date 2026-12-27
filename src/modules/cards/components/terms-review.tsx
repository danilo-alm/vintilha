"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { termsCycles, type TermsImpactRow } from "./terms-preview";

/** Before/after of each known invoice, shown only while the closing or due day differs. */
export function TermsReview({
  cycles,
  current,
  fromCycle,
  onFromCycle,
  invoices,
  failed,
  retry,
  blocked,
}: {
  cycles: readonly string[];
  /** Cycle in progress today. */
  current: string;
  fromCycle: string;
  onFromCycle: (cycle: string) => void;
  invoices: TermsImpactRow[] | null;
  failed: boolean;
  retry: () => void;
  /** The user tried to save before the preview was available. */
  blocked: boolean;
}) {
  const t = useTranslations("CardsExtras");
  const format = useFormatter();
  const month = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const options = termsCycles(cycles, current, fromCycle);
  const changed =
    invoices?.filter((row) => row.changes && !row.preserved) ?? [];
  const preserved = invoices?.filter((row) => row.preserved) ?? [];
  return (
    <section
      aria-labelledby="terms-review-title"
      className="rounded-lg border border-outline bg-subtle/60 p-3"
    >
      <div className="flex items-center gap-1.5">
        <h3
          id="terms-review-title"
          className="text-[13px] leading-5 font-semibold"
        >
          {t("termsTitle")}
        </h3>
        <HelpPopover label={t("termsTitle")}>{t("termsNote")}</HelpPopover>
      </div>

      <Field id="card-terms-from" label={t("termsFrom")} className="mt-2.5">
        <Select
          value={fromCycle}
          onValueChange={onFromCycle}
          options={options.map((cycle) => ({
            value: cycle,
            label:
              cycle === current
                ? t("termsCurrent", { month: month(cycle) })
                : month(cycle),
          }))}
        />
      </Field>
      {fromCycle < current && (
        <Notice tone="warning" role="note" className="mt-2.5">
          {t("termsPastWarning")}
        </Notice>
      )}
      <div aria-live="polite" className="mt-2.5">
        {failed ? (
          <Notice tone={blocked ? "danger" : "warning"} role="alert">
            <span className="block">{t("termsFailed")}</span>
            <Button
              variant="outline"
              size="sm"
              className="mt-1.5"
              onClick={retry}
            >
              {t("termsRetry")}
            </Button>
          </Notice>
        ) : !invoices ? (
          <p className="text-xs leading-4 text-muted-foreground">
            {t("termsLoading")}
          </p>
        ) : (
          <>
            <p className="text-[13px] leading-5 font-medium">
              {changed.length > 0
                ? t("termsChangedCount", { count: changed.length })
                : t("termsNoneChanged")}
            </p>
            {changed.length > 0 && <ImpactList rows={changed} month={month} />}
            {preserved.length > 0 && (
              <div className="mt-1.5">
                <Disclosure
                  summary={t("termsPreservedCount", {
                    count: preserved.length,
                  })}
                >
                  <ImpactList rows={preserved} month={month} kept />
                </Disclosure>
              </div>
            )}
            <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
              {t("termsItemsStay")}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function ImpactList({
  rows,
  month,
  kept = false,
}: {
  rows: TermsImpactRow[];
  month: (cycle: string) => string;
  kept?: boolean;
}) {
  const t = useTranslations("CardsExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const pair = (from: string, to: string) =>
    kept || from === to ? (
      day(from)
    ) : (
      <>
        {day(from)}
        <span aria-hidden="true"> → </span>
        <span className="sr-only"> {t("termsChangedTo")} </span>
        <strong className="font-semibold">{day(to)}</strong>
      </>
    );
  return (
    <ul className="mt-1 divide-y divide-divider text-[13px]">
      {rows.map((row) => (
        <li
          key={row.cycle}
          className="grid gap-x-3 py-1.5 @md:grid-cols-[minmax(0,10rem)_1fr]"
        >
          <span className="font-medium first-letter:uppercase">
            {month(row.cycle)}
          </span>
          <span className="flex flex-wrap gap-x-4 text-xs leading-5 text-muted-foreground">
            <span>
              {t("termsClosing")}: {pair(row.closing, row.newClosing)}
            </span>
            <span>
              {t("termsDue")}: {pair(row.due, row.newDue)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

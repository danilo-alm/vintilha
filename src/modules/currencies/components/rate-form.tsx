"use client";
import { useLocale, useTranslations } from "next-intl";
import type { Values } from "@/components/forms/fields";
import { QuestionForm } from "@/components/forms/question-form";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { useRecordDay } from "@/lib/use-day-month";
import { rateDetailsOf, rateProblems } from "../read-models/rate-answers";
import { currencies, presentationCurrency } from "../domain/fx";
import { currencyLabel } from "./format";

/** BRL for one unit of the currency. Informing the same currency and date replaces the rate. */
export function RateForm({
  today,
  initialCurrency,
  offered = currencies,
}: {
  today: string;
  initialCurrency?: string;
  /** Currencies in question where the form opens; one alone is not asked. */
  offered?: readonly string[];
}) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const day = useRecordDay();
  const dialog = useFormDialog();
  const options = offered.filter((code) => code !== presentationCurrency);
  const known =
    options.find((code) => code === initialCurrency) ??
    (options.length === 1 ? options[0]! : "");
  const details = (values: Values) => rateDetailsOf(values, t("manual"));
  return (
    <QuestionForm
      name={`rate-${known}`}
      endpoint="/api/ledger/rates"
      initial={{ currency: known, rate: "", date: today, source: "" }}
      data={({ currency }) => [
        {
          id: "currency",
          question: known ? undefined : t("currencyQuestion"),
          fields: [
            {
              name: "currency",
              label: t("currency"),
              type: "select",
              options: options.map((code) => ({
                value: code,
                label: currencyLabel(code, locale),
              })),
            },
          ],
        },
        {
          id: "rate",
          question: t("rateQuestion", { currency: String(currency) }),
          label: t("rateLine"),
          fields: [
            {
              name: "rate",
              label: t("rate", { currency: String(currency) }),
              type: "decimal",
              places: 8,
              positive: true,
              currency: "BRL",
              hint: t("rateHint"),
            },
          ],
        },
        {
          id: "date",
          fields: [
            {
              name: "date",
              label: t("date"),
              type: "date",
              hint: t("dateHint"),
            },
          ],
        },
        {
          id: "source",
          fields: [
            {
              name: "source",
              label: t("source"),
              type: "text",
              optional: true,
              hint: t("sourceHint"),
            },
          ],
        },
      ]}
      build={details}
      problems={(values) => rateProblems(details(values))}
      message={(field) => (field === "rate" ? t("rateError") : undefined)}
      summary={(values) => (
        <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
          {t("rateFrom", { date: day(String(values.date)) })}
        </p>
      )}
      submitLabel={t("save")}
      savedLabel={t("saved")}
      reviewHref="/app/accounts/rates"
      // Opened from a "?currency=" link: a reload should not reopen the form.
      redirectTo={
        dialog && !dialog.preserveRoute
          ? () => "/app/accounts/rates"
          : undefined
      }
    />
  );
}

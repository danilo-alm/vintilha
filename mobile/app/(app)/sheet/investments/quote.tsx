import { useState } from "react";
import { useTranslations } from "use-intl";
import { useRecordDay } from "@/lib/use-day-month";
import { reservedQuoteSource } from "@/modules/investments/components/market-windows";
import {
  manualQuoteNatures,
  type Quote,
} from "@/modules/investments/domain/portfolio";
import {
  asRecorded,
  quoteAnswers,
  quoteDetailsOf,
  quoteProblems,
} from "@/modules/investments/read-models/asset-record-answers";
import { DateField, FieldGroup, SelectField, TextField } from "~/forms/fields";
import {
  DecimalField,
  PendingSheet,
  StaticField,
  useAnswers,
  useRecordWrite,
} from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { useAssetPage, type AssetPage } from "~/investments/use-asset-page";

export default function QuoteSheet() {
  const { id, page } = useAssetPage();
  const t = useTranslations("Investments");
  const quote = page?.view.quotes.find((item) => item.id === id);
  if (!page || (id && !quote))
    return <PendingSheet title={t(id ? "editQuote" : "addQuote")} />;
  return <QuoteForm page={page} quote={quote} />;
}

function QuoteForm({ page, quote }: { page: AssetPage; quote?: Quote }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const [record] = useState(quote);
  const reserved = record ? reservedQuoteSource(record) : null;
  const details = (answers: ReturnType<typeof quoteAnswers>) =>
    quoteDetailsOf(answers, page.view.asset.id, record, !!reserved);
  const { values, set, bad, ready } = useAnswers(
    () => quoteAnswers(page.today, record, !!reserved),
    (answers) => quoteProblems(details(answers), !!record),
  );
  const write = useRecordWrite("/api/investments/quotes");
  // A recorded market price that changes becomes the person's: they say what it is.
  const kept = asRecorded(values, record);
  const delayed = record?.nature === "delayed" && kept;
  return (
    <Sheet
      title={t(record ? "editQuote" : "addQuote")}
      onSave={() => {
        if (ready()) void write.save(details(values), record);
      }}
      saving={write.pending}
      error={write.error}
    >
      <FieldGroup
        title={page.view.asset.ticker ?? page.view.asset.name}
        note={t("priceHint")}
      >
        <DecimalField
          label={t("price")}
          value={values.price}
          onChange={(price) => set({ price })}
          error={bad("price", extras("priceError"))}
        />
        <DateField
          label={t("quoteDate")}
          value={values.date}
          max={page.today}
          onChange={(date) => set({ date })}
          error={bad("date", t("invalidField"))}
        />
      </FieldGroup>
      <FieldGroup
        note={
          record?.nature === "delayed"
            ? t("natureDelayedHelp")
            : extras("quoteOn", {
                date: day(values.date),
                type: t(`nature_${values.nature as "close"}`),
              })
        }
      >
        {delayed ? (
          <StaticField label={t("nature")}>{t("nature_delayed")}</StaticField>
        ) : (
          <SelectField
            label={t("nature")}
            value={values.nature}
            options={manualQuoteNatures.map((nature) => ({
              value: nature,
              label: t(`nature_${nature}`),
            }))}
            onChange={(nature) => set({ nature })}
          />
        )}
        {reserved && kept ? (
          <StaticField label={t("quoteSourceLabel")}>
            {t(`quoteSource_${reserved}`)}
          </StaticField>
        ) : (
          <TextField
            label={t("quoteSourceLabel")}
            maxLength={80}
            value={values.source}
            onChangeText={(source) => set({ source })}
          />
        )}
      </FieldGroup>
    </Sheet>
  );
}

import { useLocale, useTranslations } from "use-intl";
import {
  eventEffectKey,
  formatDecimal,
} from "@/modules/investments/components/format-decimal";
import { eventTypes } from "@/modules/investments/domain/performance";
import {
  eventAnswers,
  eventDetailsOf,
  eventEffect,
  eventProblems,
} from "@/modules/investments/read-models/asset-record-answers";
import { DateField, FieldGroup, Segmented, TextField } from "~/forms/fields";
import {
  DecimalField,
  PendingSheet,
  useAnswers,
  useRecordWrite,
} from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { useAssetPage, type AssetPage } from "~/investments/use-asset-page";
import { Notice } from "~/ui/layout";

export default function EventSheet() {
  const { page } = useAssetPage();
  const extras = useTranslations("InvestmentsExtras");
  return page ? (
    <EventForm page={page} />
  ) : (
    <PendingSheet title={extras("addEvent")} />
  );
}

function EventForm({ page }: { page: AssetPage }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const locale = useLocale();
  const details = (answers: ReturnType<typeof eventAnswers>) =>
    eventDetailsOf(answers, page.view.asset.id);
  const { values, set, bad, ready } = useAnswers(
    () => ({
      ...eventAnswers(),
      type: eventTypes[0] as string,
      date: page.today,
    }),
    (answers) => eventProblems(details(answers)),
  );
  const write = useRecordWrite("/api/investments/events");
  const effect = eventEffect(details(values));
  return (
    <Sheet
      title={extras("addEvent")}
      onSave={() => {
        if (ready()) void write.save(details(values));
      }}
      saving={write.pending}
      error={write.error}
      errorText={write.error === "invalid" ? extras("eventInvalid") : null}
    >
      <Segmented
        label={extras("eventType")}
        options={eventTypes.map((type) => ({
          value: type,
          label: extras(`event_${type}`),
        }))}
        value={values.type as (typeof eventTypes)[number]}
        onChange={(type) => set({ type })}
      />
      <FieldGroup
        title={page.view.asset.ticker ?? page.view.asset.name}
        note={
          effect
            ? extras(eventEffectKey(effect.from), {
                from: formatDecimal(effect.from, locale),
                to: formatDecimal(effect.to, locale),
              })
            : extras("eventFormNote")
        }
      >
        <DecimalField
          label={extras("factorFrom")}
          value={values.factorFrom}
          onChange={(factorFrom) => set({ factorFrom })}
          error={bad("factorFrom", extras("factorHint"))}
        />
        <DecimalField
          label={extras("factorTo")}
          value={values.factorTo}
          onChange={(factorTo) => set({ factorTo })}
          error={bad("factorTo", extras("factorHint"))}
        />
      </FieldGroup>
      {effect?.swapped && (
        <Notice tone="warning">{extras("eventDirectionWarning")}</Notice>
      )}
      <FieldGroup note={extras("eventDateHint")}>
        <DateField
          label={extras("eventDate")}
          value={values.date}
          onChange={(date) => set({ date })}
          error={bad("date", t("invalidField"))}
        />
      </FieldGroup>
      <FieldGroup>
        <TextField
          label={extras("itemNoteLine")}
          multiline
          maxLength={300}
          value={values.note}
          onChangeText={(note) => set({ note })}
        />
      </FieldGroup>
    </Sheet>
  );
}

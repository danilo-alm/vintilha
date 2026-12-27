import { Fragment, useState } from "react";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useDayMonth } from "@/lib/use-day-month";
import { useNotificationCenter } from "@/lib/entity-selectors";
import {
  notificationTypes,
  type NotificationPreferences,
} from "@/modules/notifications/domain/notifications";
import {
  frequencySummary,
  preferencesAnswers,
  preferencesDetailsOf,
  preferencesProblems,
  quietSummary,
} from "@/modules/notifications/read-models/preferences-answers";
import { useWrite } from "~/data/use-write";
import {
  FieldGroup,
  FoldRow,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { OptionalDateField, useAnswers } from "~/forms/record";
import { barIcons } from "~/ui/bar-icons";
import { LoadError, Loading, Notice, Screen } from "~/ui/layout";
import { useColors } from "~/ui/preferences";

const hours = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, "0")}:00`,
}));
const frequencies = ["immediate", "daily", "weekly"] as const;

export default function Preferences() {
  const t = useTranslations("Notifications");
  const query = useNotificationCenter();
  return (
    <>
      <Stack.Screen options={{ title: t("tabPreferences") }} />
      {query.error ? (
        <LoadError retry={query.retry} />
      ) : query.data ? (
        <Form preferences={query.data.preferences} />
      ) : (
        <Loading blocks={[400, 160]} />
      )}
    </>
  );
}

function Form({ preferences }: { preferences: NotificationPreferences }) {
  const t = useTranslations("Notifications");
  const flow = useTranslations("LedgerFlow");
  const mobile = useTranslations("Mobile");
  const format = useFormatter();
  const router = useRouter();
  const colors = useColors();
  const day = useDayMonth();
  const today = todayInBrazil();
  const [record] = useState(preferences);
  const [open, setOpen] = useState({ frequency: false, quiet: false });
  const { pending, error, send } = useWrite();
  const { values, set, refused, bad, ready } = useAnswers(
    () => preferencesAnswers(record, today),
    preferencesProblems,
  );
  const { types } = values;
  const setType = (
    type: keyof typeof types,
    patch: Partial<(typeof types)[typeof type]>,
  ) => set({ types: { ...types, [type]: { ...types[type], ...patch } } });
  const quietHours = [{ value: "", label: t("quietOff") }, ...hours];
  const often = frequencySummary(types);
  const quiet = quietSummary(values, today);
  const hourOf = (value: string) => hours[Number(value)]!.label;
  const silence =
    [
      quiet.incomplete && t("quietIncomplete"),
      quiet.hours &&
        t("quietBetween", {
          start: hourOf(quiet.hours.start),
          end: hourOf(quiet.hours.end),
        }),
      quiet.mutedUntil && t("quietAllUntil", { date: day(quiet.mutedUntil) }),
    ]
      .filter(Boolean)
      .join(" · ") || t("quietOff");
  const save = async () => {
    if (!ready()) {
      // What has to be corrected is never left behind a closed line.
      if (preferencesProblems(values).includes("quiet"))
        setOpen((now) => ({ ...now, quiet: true }));
      return;
    }
    const saved = await send(
      "/api/notifications/preferences",
      "PUT",
      preferencesDetailsOf(values, record.version),
    );
    if (saved) router.back();
  };
  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={barIcons.check}
          iconRenderingMode="template"
          variant="prominent"
          tintColor={colors.primary}
          accessibilityLabel={mobile("save")}
          disabled={pending}
          onPress={() => void save()}
        />
      </Stack.Toolbar>
      <Screen refreshable={false}>
        {error && <Notice tone="danger">{flow(error)}</Notice>}
        {refused.includes("quiet") && (
          <Notice tone="danger">{t("quietInvalid")}</Notice>
        )}
        <FieldGroup title={t("typesTitle")} note={t("onlyInApp")}>
          {notificationTypes.map((type) => (
            <Fragment key={type}>
              <SwitchField
                label={t(`type_${type}`)}
                value={types[type].enabled}
                onChange={(enabled) => setType(type, { enabled })}
              />
              {type === "due-soon" && (
                <TextField
                  label={t("dueSoonDaysShort")}
                  keyboardType="number-pad"
                  maxLength={2}
                  value={values.days}
                  onChangeText={(days) =>
                    set({ days: days.replace(/\D/g, "") })
                  }
                  error={bad("days", t("dueSoonDaysHint"))}
                />
              )}
            </Fragment>
          ))}
          <FoldRow
            label={t("frequency")}
            summary={
              often.count === often.total
                ? t(`frequency_${often.frequency}`)
                : t("frequencyMostly", {
                    frequency: t(`frequency_${often.frequency}`),
                    count: often.count,
                    total: often.total,
                  })
            }
            open={open.frequency}
            onChange={(frequency) => setOpen({ ...open, frequency })}
          />
          {open.frequency &&
            notificationTypes
              .filter((type) => types[type].enabled)
              .map((type) => (
                <SelectField
                  key={type}
                  label={t(`type_${type}`)}
                  value={types[type].frequency}
                  options={frequencies.map((frequency) => ({
                    value: frequency,
                    label: t(`frequency_${frequency}`),
                  }))}
                  onChange={(frequency) =>
                    setType(type, {
                      frequency: frequency as (typeof frequencies)[number],
                    })
                  }
                />
              ))}
        </FieldGroup>
        <FieldGroup title={t("digestTitle")} note={t("digestNote")}>
          <SelectField
            label={t("digestHour")}
            value={values.digestHour}
            options={hours}
            onChange={(digestHour) => set({ digestHour })}
          />
          <SelectField
            label={t("digestWeekday")}
            value={values.digestWeekday}
            // The first of January of 2023 was a Sunday, the day zero.
            options={Array.from({ length: 7 }, (_, day) => ({
              value: String(day),
              label: format.dateTime(new Date(Date.UTC(2023, 0, 1 + day, 12)), {
                weekday: "long",
                timeZone: "UTC",
              }),
            }))}
            onChange={(digestWeekday) => set({ digestWeekday })}
          />
        </FieldGroup>
        <FieldGroup note={open.quiet ? t("quietNote") : undefined}>
          <FoldRow
            label={t("quietTitle")}
            summary={silence}
            wrong={quiet.incomplete}
            open={open.quiet}
            onChange={(next) => setOpen({ ...open, quiet: next })}
          />
          {open.quiet && (
            <>
              <SelectField
                label={t("quietStart")}
                value={values.quietStart}
                options={quietHours}
                onChange={(quietStart) => set({ quietStart })}
              />
              <SelectField
                label={t("quietEnd")}
                value={values.quietEnd}
                options={quietHours}
                onChange={(quietEnd) => set({ quietEnd })}
              />
              <OptionalDateField
                label={t("mutedUntil")}
                value={values.mutedUntil}
                start={today}
                min={today}
                onChange={(mutedUntil) => set({ mutedUntil })}
              />
            </>
          )}
        </FieldGroup>
      </Screen>
    </>
  );
}

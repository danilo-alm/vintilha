import { useState } from "react";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useNotificationCenter } from "@/lib/entity-selectors";
import {
  notificationTypes,
  type NotificationPreferences,
} from "@/modules/notifications/domain/notifications";
import {
  preferencesAnswers,
  preferencesDetailsOf,
  preferencesProblems,
} from "@/modules/notifications/read-models/preferences-answers";
import { useWrite } from "~/data/use-write";
import {
  FieldGroup,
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
  const [record] = useState(preferences);
  const { pending, error, send } = useWrite();
  const { values, set, refused, bad, ready } = useAnswers(
    () => preferencesAnswers(record),
    preferencesProblems,
  );
  const { types } = values;
  const setType = (
    type: keyof typeof types,
    patch: Partial<(typeof types)[typeof type]>,
  ) => set({ types: { ...types, [type]: { ...types[type], ...patch } } });
  const quiet = [{ value: "", label: t("quietOff") }, ...hours];
  const save = async () => {
    if (!ready()) return;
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
            <SwitchField
              key={type}
              label={t(`type_${type}`)}
              value={types[type].enabled}
              onChange={(enabled) => setType(type, { enabled })}
            />
          ))}
        </FieldGroup>
        <FieldGroup title={t("digestTitle")} note={t("digestNote")}>
          {notificationTypes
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
        <FieldGroup title={t("quietTitle")} note={t("quietNote")}>
          <SelectField
            label={t("quietStart")}
            value={values.quietStart}
            options={quiet}
            onChange={(quietStart) => set({ quietStart })}
          />
          <SelectField
            label={t("quietEnd")}
            value={values.quietEnd}
            options={quiet}
            onChange={(quietEnd) => set({ quietEnd })}
          />
          <OptionalDateField
            label={t("mutedUntil")}
            value={values.mutedUntil}
            start={todayInBrazil()}
            min={todayInBrazil()}
            onChange={(mutedUntil) => set({ mutedUntil })}
          />
        </FieldGroup>
        <FieldGroup note={t("dueSoonDaysHint")}>
          <TextField
            label={t("dueSoonDays")}
            keyboardType="number-pad"
            maxLength={2}
            value={values.days}
            onChangeText={(days) => set({ days: days.replace(/\D/g, "") })}
            error={bad("days", t("dueSoonDaysHint"))}
          />
        </FieldGroup>
      </Screen>
    </>
  );
}

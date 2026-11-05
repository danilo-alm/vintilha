"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Select } from "@/components/ui/select";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  notificationTypes,
  type NotificationPreferences,
  type TypePreference,
} from "../domain/notifications";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { Checkbox } from "@/components/ui/checkbox";

const hours = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, "0")}:00`,
}));
/** The application's civil day is UTC-3: "until this date" means its last second there. */
const endOfDay = (day: string) => {
  const [year, month, date] = day.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(year, month - 1, date + 1, 2, 59, 59)).toISOString();
};
const civilDay = (iso: string) =>
  new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
const frequencies = ["immediate", "daily", "weekly"] as const;

export function PreferencesForm({
  preferences,
  today,
  weekdays,
}: {
  preferences: NotificationPreferences;
  today: string;
  weekdays: string[];
}) {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const [types, setTypes] = useState(preferences.types);
  const [digestHour, setDigestHour] = useState(String(preferences.digestHour));
  const [digestWeekday, setDigestWeekday] = useState(
    String(preferences.digestWeekday),
  );
  const [quietStart, setQuietStart] = useState(
    preferences.quietStart === null ? "" : String(preferences.quietStart),
  );
  const [quietEnd, setQuietEnd] = useState(
    preferences.quietEnd === null ? "" : String(preferences.quietEnd),
  );
  const [mutedUntil, setMutedUntil] = useState(
    preferences.mutedUntil ? civilDay(preferences.mutedUntil) : "",
  );
  const [days, setDays] = useState(String(preferences.dueSoonDays));
  const [saved, setSaved] = useState(false);
  const [bad, setBad] = useState<string[]>([]);
  const setType = (type: keyof typeof types, patch: Partial<TypePreference>) =>
    setTypes((current) => ({
      ...current,
      [type]: { ...current[type], ...patch },
    }));
  const quietOptions = [{ value: "", label: t("quietOff") }, ...hours];
  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setSaved(false);
        const dueDays = Number(days);
        const problems = [
          ...(/^\d{1,2}$/.test(days) && dueDays >= 1 && dueDays <= 30
            ? []
            : ["days"]),
          // Quiet hours need both ends, and an equal pair would mean nothing.
          ...((quietStart === "") !== (quietEnd === "") ||
          (quietStart !== "" && quietStart === quietEnd)
            ? ["quiet"]
            : []),
        ];
        setBad(problems);
        if (problems.length) return;
        const result = await send("/api/notifications/preferences", "PUT", {
          version: preferences.version,
          types,
          digestHour: Number(digestHour),
          digestWeekday: Number(digestWeekday),
          quietStart: quietStart === "" ? null : Number(quietStart),
          quietEnd: quietEnd === "" ? null : Number(quietEnd),
          mutedUntil: mutedUntil ? endOfDay(mutedUntil) : null,
          dueSoonDays: dueDays,
        });
        if (!result) return;
        setSaved(true);
        router.refresh();
      }}
    >
      <fieldset disabled={pending} className="contents">
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Panel flush title={t("typesTitle")} description={t("typesNote")}>
            <ul className="divide-y divide-divider">
              {notificationTypes.map((type) => (
                <li
                  key={type}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2"
                >
                  <Checkbox
                    checked={types[type].enabled}
                    onChange={(e) =>
                      setType(type, { enabled: e.target.checked })
                    }
                    label={t(`type_${type}`)}
                  />
                  <Select
                    id={`frequency-${type}`}
                    aria-label={t("frequencyOf", {
                      name: t(`type_${type}`),
                    })}
                    className="mt-0 w-36 shrink-0"
                    disabled={!types[type].enabled}
                    value={types[type].frequency}
                    onValueChange={(value) =>
                      setType(type, {
                        frequency: value as TypePreference["frequency"],
                      })
                    }
                    options={frequencies.map((frequency) => ({
                      value: frequency,
                      label: t(`frequency_${frequency}`),
                    }))}
                  />
                </li>
              ))}
            </ul>
          </Panel>
          <div className="min-w-0 space-y-3">
            <Panel title={t("digestTitle")} description={t("digestNote")}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="digest-hour" label={t("digestHour")}>
                  <Select
                    value={digestHour}
                    onValueChange={setDigestHour}
                    options={hours}
                  />
                </Field>
                <Field id="digest-weekday" label={t("digestWeekday")}>
                  <Select
                    value={digestWeekday}
                    onValueChange={setDigestWeekday}
                    options={weekdays.map((label, value) => ({
                      value: String(value),
                      label,
                    }))}
                  />
                </Field>
              </div>
            </Panel>
            <Panel title={t("quietTitle")} description={t("quietNote")}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="quiet-start" label={t("quietStart")}>
                  <Select
                    value={quietStart}
                    onValueChange={setQuietStart}
                    options={quietOptions}
                    aria-invalid={bad.includes("quiet")}
                  />
                </Field>
                <Field id="quiet-end" label={t("quietEnd")}>
                  <Select
                    value={quietEnd}
                    onValueChange={setQuietEnd}
                    options={quietOptions}
                    aria-invalid={bad.includes("quiet")}
                  />
                </Field>
                {bad.includes("quiet") && (
                  <FieldError className="mt-0 sm:col-span-2">
                    {t("quietInvalid")}
                  </FieldError>
                )}
                <Field
                  id="muted-until"
                  label={t("mutedUntil")}
                  help={
                    <HelpPopover label={t("mutedUntil")}>
                      {t("mutedUntilHint")}
                    </HelpPopover>
                  }
                >
                  <DateField
                    min={today}
                    value={mutedUntil}
                    onChange={(e) => setMutedUntil(e.target.value)}
                  />
                </Field>
                <Field
                  id="due-days"
                  label={t("dueSoonDays")}
                  help={
                    <HelpPopover label={t("dueSoonDays")}>
                      {t("dueSoonDaysHint")}
                    </HelpPopover>
                  }
                  error={bad.includes("days") && t("dueSoonDaysHint")}
                >
                  <Input
                    inputMode="numeric"
                    value={days}
                    aria-invalid={bad.includes("days")}

                    onChange={(e) => setDays(e.target.value)}
                  />
                </Field>
              </div>
            </Panel>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          {saved && (
            <p role="status" className="text-[13px] font-medium text-success">
              {t("saved")}
            </p>
          )}
          <Button type="submit" aria-busy={pending}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </fieldset>
      <div className="mt-2">
        <MutationError
          error={error}
          reviewHref="/app/notifications/preferences"
        />
      </div>
    </form>
  );
}

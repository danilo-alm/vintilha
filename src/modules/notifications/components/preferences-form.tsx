"use client";
import { notify } from "@/lib/notify";
import { HelpPopover } from "@/components/ui/help-popover";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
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
import {
  frequencySummary,
  preferencesAnswers,
  preferencesDetailsOf,
  preferencesProblems,
  quietSummary,
} from "../read-models/preferences-answers";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { Checkbox } from "@/components/ui/checkbox";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { usePeriod } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";

const hours = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, "0")}:00`,
}));
const frequencies = ["immediate", "daily", "weekly"] as const;
/** What a closed group holds. Two values stack on a narrow screen, each on its own line. */
const summaryValue =
  "flex flex-wrap justify-end gap-x-3 text-end font-normal text-muted-foreground";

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
  const period = usePeriod();
  const router = useRouter();
  const quietBox = useRef<HTMLDivElement>(null);
  const { pending, error, send } = useMutation();
  const [initial] = useState(() => preferencesAnswers(preferences, today));
  const [types, setTypes] = useState(initial.types);
  const [digestHour, setDigestHour] = useState(initial.digestHour);
  const [digestWeekday, setDigestWeekday] = useState(initial.digestWeekday);
  const [quietStart, setQuietStart] = useState(initial.quietStart);
  const [quietEnd, setQuietEnd] = useState(initial.quietEnd);
  const [mutedUntil, setMutedUntil] = useState(initial.mutedUntil);
  const [days, setDays] = useState(initial.days);
  const [bad, setBad] = useState<string[]>([]);
  const setType = (type: keyof typeof types, patch: Partial<TypePreference>) =>
    setTypes((current) => ({
      ...current,
      [type]: { ...current[type], ...patch },
    }));
  const quietOptions = [{ value: "", label: t("quietOff") }, ...hours];
  const answers = {
    types,
    digestHour,
    digestWeekday,
    quietStart,
    quietEnd,
    mutedUntil,
    days,
  };
  const often = frequencySummary(types);
  const quiet = quietSummary(answers, today);
  const hourOf = (value: string) => hours[Number(value)]!.label;
  const quietParts = [
    quiet.incomplete && t("quietIncomplete"),
    quiet.hours &&
      t("quietBetween", {
        start: hourOf(quiet.hours.start),
        end: hourOf(quiet.hours.end),
      }),
    quiet.mutedUntil &&
      t("quietAllUntil", { date: period.day(quiet.mutedUntil) }),
  ].filter((part) => typeof part === "string");
  if (!quietParts.length) quietParts.push(t("quietOff"));
  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        const problems = preferencesProblems(answers);
        setBad(problems);
        // A day that cannot be read is known only by its field, which holds "" meanwhile.
        const wrongDay = [
          ...(quietBox.current?.querySelectorAll("input") ?? []),
        ].find((input) => !input.validity.valid);
        // Nothing inside a closed group can take the focus.
        if (problems.includes("quiet") || wrongDay)
          quietBox.current?.querySelector("details")?.setAttribute("open", "");
        if (problems.length) {
          focusFirstInvalid(event.currentTarget);
          return;
        }
        if (wrongDay) {
          wrongDay.focus();
          return;
        }
        const result = await send(
          "/api/notifications/preferences",
          "PUT",
          preferencesDetailsOf(answers, preferences.version),
        );
        if (!result) return;
        notify(t("saved"));
        router.refresh();
      }}
    >
      <fieldset disabled={pending} className="contents">
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Panel flush title={t("typesTitle")} description={t("typesNote")}>
            <ul className="rows">
              {notificationTypes.map((type) => (
                <li key={type} className="px-4 py-0.5 pointer-fine:py-1">
                  <Checkbox
                    checked={types[type].enabled}
                    onChange={(e) =>
                      setType(type, { enabled: e.target.checked })
                    }
                    label={t(`type_${type}`)}
                  />
                  {type === "due-soon" && (
                    // One line under what it controls; the error takes the line below, whole.
                    <Field
                      id="due-days"
                      label={t("dueSoonDaysShort")}
                      help={
                        <HelpPopover label={t("dueSoonDays")}>
                          {t("dueSoonDaysHint")}
                        </HelpPopover>
                      }
                      error={bad.includes("days") && t("dueSoonDaysHint")}
                      className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-3 ps-6.5 pb-2 [&>:first-child]:mb-0 [&>[role=alert]]:col-span-2"
                    >
                      <Input
                        inputMode="numeric"
                        value={days}
                        aria-invalid={bad.includes("days")}
                        onChange={(e) => setDays(e.target.value)}
                      />
                    </Field>
                  )}
                </li>
              ))}
            </ul>
            <Disclosure
              variant="card"
              className="rounded-none border-0 border-t border-divider"
              summary={t("frequency")}
              meta={
                <span className={summaryValue}>
                  {often.count === often.total
                    ? t(`frequency_${often.frequency}`)
                    : t("frequencyMostly", {
                        frequency: t(`frequency_${often.frequency}`),
                        count: often.count,
                        total: often.total,
                      })}
                </span>
              }
            >
              <ul className="space-y-2">
                {notificationTypes.map((type) => (
                  <li
                    key={type}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "text-[13px] leading-5",
                        !types[type].enabled && "text-muted-foreground",
                      )}
                    >
                      {t(`type_${type}`)}
                    </span>
                    <Select
                      id={`frequency-${type}`}
                      aria-label={t("frequencyOf", {
                        name: t(`type_${type}`),
                      })}
                      className="mt-0 w-36 shrink-0 max-[22.4rem]:w-[7.75rem]"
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
            </Disclosure>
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
            <div ref={quietBox}>
              <Disclosure
                variant="card"
                summary={t("quietTitle")}
                meta={
                  <span
                    className={cn(
                      summaryValue,
                      quiet.incomplete && "text-danger",
                    )}
                  >
                    {quietParts.map((part) => (
                      <span key={part} className="whitespace-nowrap">
                        {part}
                      </span>
                    ))}
                  </span>
                }
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id="quiet-start"
                    label={t("quietStart")}
                    help={
                      <HelpPopover label={t("quietTitle")}>
                        {t("quietNote")}
                      </HelpPopover>
                    }
                  >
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
                </div>
              </Disclosure>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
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

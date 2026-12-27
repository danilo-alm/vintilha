import type { NotificationPreferences } from "../domain/notifications";

/** What a person answers about the alerts, as the fields hold it; "" is what is turned off. */
export interface PreferencesAnswers {
  types: NotificationPreferences["types"];
  digestHour: string;
  digestWeekday: string;
  quietStart: string;
  quietEnd: string;
  /** Civil day, YYYY-MM-DD. */
  mutedUntil: string;
  days: string;
}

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

export const preferencesAnswers = (
  preferences: NotificationPreferences,
): PreferencesAnswers => ({
  types: preferences.types,
  digestHour: String(preferences.digestHour),
  digestWeekday: String(preferences.digestWeekday),
  quietStart:
    preferences.quietStart === null ? "" : String(preferences.quietStart),
  quietEnd: preferences.quietEnd === null ? "" : String(preferences.quietEnd),
  mutedUntil: preferences.mutedUntil ? civilDay(preferences.mutedUntil) : "",
  days: String(preferences.dueSoonDays),
});

export function preferencesProblems({
  days,
  quietStart,
  quietEnd,
}: PreferencesAnswers): ("days" | "quiet")[] {
  const dueDays = Number(days);
  return [
    ...(/^\d{1,2}$/.test(days) && dueDays >= 1 && dueDays <= 30
      ? []
      : (["days"] as const)),
    // Quiet hours need both ends, and an equal pair would mean nothing.
    ...((quietStart === "") !== (quietEnd === "") ||
    (quietStart !== "" && quietStart === quietEnd)
      ? (["quiet"] as const)
      : []),
  ];
}

/** What the server receives. */
export const preferencesDetailsOf = (
  answers: PreferencesAnswers,
  version: number,
) => ({
  version,
  types: answers.types,
  digestHour: Number(answers.digestHour),
  digestWeekday: Number(answers.digestWeekday),
  quietStart: answers.quietStart === "" ? null : Number(answers.quietStart),
  quietEnd: answers.quietEnd === "" ? null : Number(answers.quietEnd),
  mutedUntil: answers.mutedUntil ? endOfDay(answers.mutedUntil) : null,
  dueSoonDays: Number(answers.days),
});

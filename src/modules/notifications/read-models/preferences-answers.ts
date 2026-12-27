import {
  notificationTypes,
  type NotificationPreferences,
  type TypePreference,
} from "../domain/notifications";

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

/** A silence that ended before `today` silences nothing, so it is not an answer any more. */
const stillMuted = (iso: string | null, today: string) => {
  const day = iso ? civilDay(iso) : "";
  return day >= today ? day : "";
};

export const preferencesAnswers = (
  preferences: NotificationPreferences,
  today = "",
): PreferencesAnswers => ({
  types: preferences.types,
  digestHour: String(preferences.digestHour),
  digestWeekday: String(preferences.digestWeekday),
  quietStart:
    preferences.quietStart === null ? "" : String(preferences.quietStart),
  quietEnd: preferences.quietEnd === null ? "" : String(preferences.quietEnd),
  mutedUntil: stillMuted(preferences.mutedUntil, today),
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

/**
 * The most common frequency among the alerts that are on, and how many of them use it. An alert
 * that is off only counts when all are off. In a tie, the most frequent one comes first.
 */
export function frequencySummary(types: PreferencesAnswers["types"]) {
  const on = notificationTypes.filter((type) => types[type].enabled);
  const counted = on.length ? on : notificationTypes;
  const [most] = (["immediate", "daily", "weekly"] as const)
    .map((frequency) => ({
      frequency: frequency as TypePreference["frequency"],
      count: counted.filter((type) => types[type].frequency === frequency)
        .length,
    }))
    .sort((a, b) => b.count - a.count);
  return { ...most!, total: counted.length };
}

/** What is silent: the daily hours, everything until a day, both, or nothing (all `null`). */
export function quietSummary(answers: PreferencesAnswers, today: string) {
  const { quietStart, quietEnd, mutedUntil } = answers;
  const incomplete = preferencesProblems(answers).includes("quiet");
  return {
    incomplete,
    hours:
      quietStart === "" || incomplete
        ? null
        : { start: quietStart, end: quietEnd },
    mutedUntil: mutedUntil >= today ? mutedUntil : null,
  };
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

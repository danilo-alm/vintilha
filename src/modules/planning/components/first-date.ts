import { useFormatter, useTranslations } from "next-intl";
import { useRecordDay } from "@/lib/use-day-month";
import type { RecurrenceDetails } from "../domain/recurrence";
import { firstOccurrence } from "../read-models/recurrence-answers";

/** When a series shows up, and why it is not on its own day; null when it never does. */
export function useFirstDate() {
  const p = useTranslations("Plans");
  const day = useRecordDay();
  const format = useFormatter();
  return (
    details: RecurrenceDetails,
    since: string,
    /** It already exists: the date is the next one, not the first. */
    past: boolean,
  ) => {
    const first = firstOccurrence(details, since);
    if (!first) return null;
    const date = day(first.effective);
    const which = past ? "next" : "first";
    return first.movedBy === null
      ? p("appears", { which, date })
      : p("appearsMoved", {
          which,
          date,
          day: Number(first.date.slice(8)),
          reason:
            first.movedBy === "weekend"
              ? format.dateTime(new Date(`${first.date}T12:00:00Z`), {
                  weekday: "long",
                  timeZone: "UTC",
                })
              : p("holidayName", { holiday: first.movedBy }),
        });
  };
}

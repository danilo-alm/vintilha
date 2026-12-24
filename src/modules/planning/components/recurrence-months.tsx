"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import type { RecurrenceDetails } from "../domain/recurrence";
import { recurrenceMonths } from "../read-models/recurrence-answers";

/** Three small months with the days it falls on, and the next dates in words. */
export function RecurrenceMonths({
  details,
  since,
}: {
  details: RecurrenceDetails;
  since?: string;
}) {
  const t = useTranslations("Recurrence");
  const format = useFormatter();
  const day = useRecordDay();
  const { months, next } = recurrenceMonths(details, since);
  if (!next.length) return null;
  const dates = format.list(next.map(day), { type: "unit" });
  return (
    <div className="mb-4 rounded-xl bg-subtle/60 p-3">
      <div aria-hidden="true" className="grid grid-cols-3 gap-3 sm:gap-5">
        {months.map(({ month, offset, days }) => (
          <div key={month} className="min-w-0">
            <p className="mb-1.5 truncate text-xs leading-4 text-muted-foreground">
              {format.dateTime(new Date(`${month}-15T12:00:00Z`), {
                month: "long",
                timeZone: "UTC",
              })}
            </p>
            <div className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: offset }, (_, index) => (
                <span key={`empty-${index}`} />
              ))}
              {days.map((on, index) => (
                <span
                  key={index}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-[3px] text-[9px] leading-none font-semibold",
                    on
                      ? "motion-rise bg-primary text-primary-foreground"
                      : "bg-divider",
                  )}
                >
                  {on && <span className="hidden @sm:inline">{index + 1}</span>}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[13px] leading-5">{t("nextDates", { dates })}</p>
    </div>
  );
}

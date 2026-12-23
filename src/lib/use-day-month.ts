import { useFormatter } from "next-intl";
import { todayInBrazil } from "./brazil-date";

// No "use client": screens and server components (a report) both write dates with these.

/** "12 de dez." / "Dec 12": a date near today, without the year. */
export function useDayMonth() {
  const format = useFormatter();
  return (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
}

/** For records of any age: the year appears only when it is not the current one. */
export function useRecordDay() {
  const format = useFormatter();
  const year = todayInBrazil().slice(0, 4);
  return (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      ...(value.startsWith(year) ? {} : { year: "numeric" }),
      timeZone: "UTC",
    });
}

/** "1 – 23 de dez.", or with every number when a date is not from the current year. */
export function usePeriod() {
  const format = useFormatter();
  const year = todayInBrazil().slice(0, 4);
  const at = (value: string) => new Date(`${value}T12:00:00Z`);
  const short = { day: "numeric", month: "short", timeZone: "UTC" } as const;
  const full = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  } as const;
  const style = (...dates: string[]) =>
    dates.every((date) => date.startsWith(year)) ? short : full;
  return {
    day: (value: string) => format.dateTime(at(value), style(value)),
    range: (from: string, to: string) =>
      from === to
        ? format.dateTime(at(from), style(from))
        : format.dateTimeRange(at(from), at(to), style(from, to)),
  };
}

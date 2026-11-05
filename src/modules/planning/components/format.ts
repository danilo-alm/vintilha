import { getFormatter } from "next-intl/server";

export async function dateFormatters() {
  const format = await getFormatter();
  return {
    day: (value: string) =>
      format.dateTime(new Date(`${value}T12:00:00Z`), {
        dateStyle: "medium",
        timeZone: "UTC",
      }),
    full: (value: string) =>
      format.dateTime(new Date(`${value}T12:00:00Z`), {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }),
    month: (value: string) =>
      format.dateTime(new Date(`${value.slice(0, 7)}-15T12:00:00Z`), {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
  };
}

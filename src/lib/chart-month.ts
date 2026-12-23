/**
 * A month under a chart, in one piece: "dez/26", "Dec ’26". A plain space would let the chart break
 * the label in two lines and cut the second. Takes "2026-12" or any day of the month.
 */
export function chartMonth(locale: string, month: string) {
  const date = new Date(`${month.slice(0, 7)}-15T12:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
      date,
    );
  const name = part({ month: "short" }).replace(".", "");
  const year = part({ year: "2-digit" });
  return locale.startsWith("pt") ? `${name}/${year}` : `${name}\u00a0’${year}`;
}

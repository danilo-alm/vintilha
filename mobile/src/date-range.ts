/**
 * "1 – 26 de dez.": what `Intl.DateTimeFormat.formatRange` writes, for an engine without it. What
 * both ends share is written once.
 */
export function formatRange(
  format: Intl.DateTimeFormat,
  from: Date | number,
  to: Date | number,
) {
  const start = format.formatToParts(from);
  const end = format.formatToParts(to);
  const text = (parts: Intl.DateTimeFormatPart[]) =>
    parts.map((part) => part.value).join("");
  if (text(start) === text(end)) return text(end);
  const same = (a: number, b: number) =>
    start[a]?.type === end[b]?.type && start[a]?.value === end[b]?.value;
  let after = 0;
  while (same(start.length - 1 - after, end.length - 1 - after)) after++;
  let before = 0;
  while (same(before, before)) before++;
  // "Dec 1 – 26", but never "1 de nov. – dez.": only what is larger than the day goes without it.
  if (start.slice(0, before).some((part) => part.type === "day")) before = 0;
  return `${text(start.slice(0, start.length - after))} \u2013 ${text(end.slice(before))}`;
}

import { expect, it } from "vitest";
import { formatRange } from "~/date-range";

const at = (date: string) => new Date(`${date}T12:00:00Z`);
it.each([
  ["pt-BR", "2026-12-01", "2026-12-26", false, "1 – 26 de dez."],
  ["pt-BR", "2026-11-01", "2026-12-01", false, "1 de nov. – 1 de dez."],
  [
    "pt-BR",
    "2025-12-28",
    "2026-01-03",
    true,
    "28 de dez. de 2025 – 3 de jan. de 2026",
  ],
  ["pt-BR", "2026-11-28", "2026-12-03", true, "28 de nov. – 3 de dez. de 2026"],
  ["pt-BR", "2026-12-26", "2026-12-26", false, "26 de dez."],
  ["en", "2026-12-01", "2026-12-26", false, "Dec 1 – 26"],
  ["en", "2026-11-28", "2026-12-03", false, "Nov 28 – Dec 3"],
] as const)("in %s from %s to %s", (locale, from, to, year, text) => {
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
  expect(formatRange(format, at(from), at(to))).toBe(text);
});

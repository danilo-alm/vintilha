import { expect, it } from "vitest";
import { chartMonth } from "@/lib/chart-month";

it.each([
  ["pt-BR", "dez/26"],
  ["en", "Dec\u00a0’26"],
])(
  "names a month in one piece that no chart can break, in %s",
  (locale, text) => {
    expect(chartMonth(locale, "2026-12-01")).toBe(text);
    expect(chartMonth(locale, "2026-12")).toBe(text);
  },
);

import { expect, it } from "vitest";
import { decimalOf, numberParts } from "~/number-parts";

const cases = [
  [1, { style: "currency", currency: "BRL" }],
  [-1234567.89, { style: "currency", currency: "BRL" }],
  [-1, { style: "currency", currency: "USD" }],
  [1, { style: "currency", currency: "EUR" }],
  [1_000_000, {}],
  [1.5, {}],
  [0.42, { style: "percent" }],
] as const;
it.each(
  ["pt-BR", "en"].flatMap((locale) =>
    cases.map(([value, options]) => [locale, value, options] as const),
  ),
)("reads the parts in %s of %s %j", (locale, value, options) => {
  const format = new Intl.NumberFormat(locale, options);
  expect(numberParts(format.format(value), decimalOf(locale))).toEqual(
    format.formatToParts(value),
  );
});

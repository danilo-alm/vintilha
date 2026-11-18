import type { FxRate } from "../domain/fx";

/** Rates newest first, then by currency. */
export function ratesInOrder(rates: readonly FxRate[]) {
  return [...rates].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || a.currency.localeCompare(b.currency),
  );
}

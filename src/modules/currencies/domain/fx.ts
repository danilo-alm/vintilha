import Decimal from "decimal.js";

const Fx = Decimal.clone({ precision: 40 });
/** ISO 4217 codes accepted for accounts and movements. BRL is the presentation reference (RF-14). */
export const currencies = [
  "BRL",
  "USD",
  "EUR",
  "GBP",
  "ARS",
  "CAD",
  "CHF",
  "JPY",
] as const;
export type CurrencyCode = (typeof currencies)[number];
export const presentationCurrency: CurrencyCode = "BRL";

export interface FxRateDetails {
  currency: CurrencyCode;
  /** Date the quotation refers to. A later movement uses the latest rate on or before its date. */
  date: string;
  /** BRL for one unit of `currency`, up to 8 decimal places. */
  rate: string;
  source: string;
}
export interface FxRate extends FxRateDetails {
  id: string;
  version: number;
}
export function rateOn(
  rates: readonly FxRate[],
  currency: CurrencyCode,
  date: string,
) {
  return rates
    .filter((rate) => rate.currency === currency && rate.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}
export interface Converted {
  /** Null when no rate is known: an amount is never summed as if currencies were equivalent. */
  value: string | null;
  rate: string | null;
  rateDate: string | null;
  source: string | null;
}
/** Rounded half-even to centavos; the original amount stays on the record. */
export function toPresentation(
  amount: string,
  currency: CurrencyCode,
  date: string,
  rates: readonly FxRate[],
): Converted {
  if (currency === presentationCurrency)
    return { value: amount, rate: "1", rateDate: date, source: null };
  const rate = rateOn(rates, currency, date);
  if (!rate) return { value: null, rate: null, rateDate: null, source: null };
  return {
    value: new Fx(amount)
      .times(rate.rate)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN)
      .toFixed(2),
    rate: rate.rate,
    rateDate: rate.date,
    source: rate.source,
  };
}
/**
 * Exchange variation of a foreign balance between two dates, in the presentation currency.
 * Explicit by design (RF-14): a stronger currency is neither income nor a movement.
 */
export function exchangeVariation(
  balance: string,
  currency: CurrencyCode,
  from: string,
  to: string,
  rates: readonly FxRate[],
) {
  const start = toPresentation(balance, currency, from, rates);
  const end = toPresentation(balance, currency, to, rates);
  if (start.value === null || end.value === null) return null;
  return {
    from: start,
    to: end,
    variation: new Fx(end.value).minus(start.value).toFixed(2),
  };
}

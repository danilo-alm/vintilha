import { formatMoney } from "@/lib/format-money";

/** "USD · Dólar americano", from the runtime's own data, so new locales need no new messages. */
export function currencyLabel(code: string, locale: string) {
  return `${code} · ${currencyName(code, locale)}`;
}
export function currencyName(code: string, locale: string) {
  return new Intl.DisplayNames(locale, { type: "currency" }).of(code) ?? code;
}
/** A rate keeps every informed decimal place; it is text, never converted to a number. */
export function formatRate(rate: string, locale: string) {
  return formatMoney(rate, locale, "BRL");
}

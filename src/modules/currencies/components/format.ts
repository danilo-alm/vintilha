import { formatMoney } from "@/lib/format-money";

/** "USD · Dólar americano", from the runtime's own data, so new locales need no new messages. */
export function currencyLabel(code: string, locale: string) {
  return `${code} · ${currencyName(code, locale)}`;
}
export function currencyName(code: string, locale: string) {
  return new Intl.DisplayNames(locale, { type: "currency" }).of(code) ?? code;
}
/** The source written when none was named, in the language it was saved. */
export const isManualRate = (source: string) =>
  ["Informada manualmente", "Entered manually"].includes(source);
/** A rate keeps every informed decimal place; it is text, never converted to a number. */
export function formatRate(rate: string, locale: string) {
  return formatMoney(rate, locale, "BRL");
}

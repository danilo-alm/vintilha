import {
  editMoneyText,
  formatMoneyInput,
  moneyDecimalSeparator,
  parseMoneyPaste,
} from "@/lib/money-input";

/**
 * What the field shows after the system changed its text from `before` to `raw`. The system tells
 * neither the key nor the caret, so both come from comparing the two; the rules are the web's.
 */
export function typedMoney(
  before: string,
  raw: string,
  locale: string,
  allowNegative = false,
) {
  // More than one character at once is a paste.
  const pasted =
    raw.length - before.length > 1
      ? parseMoneyPaste(raw, locale, allowNegative)
      : null;
  if (pasted !== null) return formatMoneyInput(pasted, locale);
  return editMoneyText(
    before,
    {
      raw,
      caret: raw.length,
      data: raw.length > before.length ? raw.slice(-1) : null,
      inputType:
        raw.length < before.length ? "deleteContentBackward" : undefined,
    },
    locale,
    allowNegative,
  ).text;
}

/**
 * The amount as it was being typed. Out of the field 1 is shown as 1,00, where another digit would
 * not fit and would be lost without a sign.
 */
export function resumedMoney(shown: string, locale: string) {
  const cents = `${moneyDecimalSeparator(locale)}00`;
  return shown.endsWith(cents) ? shown.slice(0, -cents.length) : shown;
}

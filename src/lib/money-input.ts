/** Exact string operations for the cents-first monetary control. No financial Number conversion. */
export function moneyDecimalSeparator(locale: string) {
  return (
    new Intl.NumberFormat(locale)
      .formatToParts(1.1)
      .find((part) => part.type === "decimal")?.value ?? "."
  );
}

/** Existing form values are decimal units, never an implicit-cent digit sequence. */
export function normalizeMoneyValue(value: string) {
  const raw = value.trim().replace(",", ".");
  if (raw === "" || raw === "-") return raw;
  const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(raw);
  if (!match) return raw;
  const integer = match[2]!.replace(/^0+(?=\d)/, "");
  return `${match[1]}${integer}.${(match[3] ?? "").padEnd(2, "0")}`;
}

export function formatMoneyInput(value: string, locale: string) {
  const match = /^(-?)(\d+)(\.\d+)?$/.exec(normalizeMoneyValue(value));
  if (!match)
    return normalizeMoneyValue(value).replace(
      ".",
      moneyDecimalSeparator(locale),
    );
  const decimal = moneyDecimalSeparator(locale);
  const integer = match[2]!.replace(
    /\B(?=(\d{3})+$)/g,
    decimal === "," ? "." : ",",
  );
  return `${match[1]}${integer}${(match[3] ?? "").replace(".", decimal)}`;
}

/** Digits typed into the control always represent minor units: 399 -> 3.99. */
export function moneyFromDigits(raw: string, allowNegative = false) {
  const negative = allowNegative && raw.trimStart().startsWith("-");
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return negative ? "-" : "";
  const padded = digits.padStart(3, "0");
  return `${negative ? "-" : ""}${padded.slice(0, -2)}.${padded.slice(-2)}`;
}

/** Formatted pasted values retain their monetary meaning; bare digit pastes use cents. */
export function parseMoneyPaste(
  raw: string,
  locale: string,
  allowNegative = false,
) {
  const text = raw
    .trim()
    .replace("\u2212", "-")
    .replace(/[^\d.,\-]/g, "");
  if (!text || /-/.test(text.slice(1))) return null;
  if (text.startsWith("-") && !allowNegative) return null;
  if (!/[.,]/.test(text)) return moneyFromDigits(text, allowNegative);
  const decimal = moneyDecimalSeparator(locale);
  const group = decimal === "," ? "." : ",";
  // Prefer the locale separator; accept the other separator for a pasted two-place decimal.
  const separator = text.includes(decimal)
    ? decimal
    : new RegExp(`\\${group}\\d{1,2}$`).test(text)
      ? group
      : null;
  const normalized = separator
    ? text.slice(0, text.lastIndexOf(separator)).replace(/[.,]/g, "") +
      "." +
      text.slice(text.lastIndexOf(separator) + 1)
    : text.replace(/[.,]/g, "");
  return /^-?\d+(?:\.\d{1,2})?$/.test(normalized)
    ? normalizeMoneyValue(normalized)
    : null;
}

/** Cursor position after the same number of significant characters from the right. */
export function moneyCaretFromRight(text: string, digitsRight: number) {
  let position = text.length;
  let remaining = digitsRight;
  while (position > 0 && remaining > 0) {
    position -= 1;
    if (/\d/.test(text[position]!)) remaining -= 1;
  }
  return position;
}

/** Delete digits adjacent to the cursor, skipping the fixed decimal separator. */
export function deleteMoneyDigit(
  text: string,
  start: number,
  end: number,
  backwards: boolean,
) {
  if (start !== end)
    return { raw: text.slice(0, start) + text.slice(end), position: start };
  let index = backwards ? start - 1 : start;
  while (index >= 0 && index < text.length && !/[\d-]/.test(text[index]!))
    index += backwards ? -1 : 1;
  if (index < 0 || index >= text.length) return { raw: text, position: start };
  if (/^[-0.,]+$/.test(text)) return { raw: "", position: 0 };
  return { raw: text.slice(0, index) + text.slice(index + 1), position: index };
}

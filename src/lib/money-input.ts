/** Exact string operations for the monetary control. No financial Number conversion. */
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

const significant = (text: string, decimal: string) =>
  [...text].filter((char) => /\d/.test(char) || char === decimal).join("");

/** The text of the field as a decimal value: a whole number is whole units, 3 -> 3.00. */
export function moneyFromText(text: string, locale: string) {
  const decimal = moneyDecimalSeparator(locale);
  const own = significant(text, decimal).replace(decimal, ".");
  const sign = text.startsWith("-") ? "-" : "";
  return own ? normalizeMoneyValue(`${sign}${own}`) : sign;
}

/**
 * What the field shows after a key: thousands grouped, the separator only after it is typed and
 * at most two decimal places. The caret stays after the same digit.
 */
export function editMoneyText(
  previous: string,
  edit: {
    raw: string;
    caret: number;
    /** What was typed, when it is known. */
    data?: string | null;
    inputType?: string;
  },
  locale: string,
  allowNegative = false,
) {
  const decimal = moneyDecimalSeparator(locale);
  let { raw } = edit;
  const { data, inputType } = edit;
  let at = edit.caret;
  let negative = allowNegative && raw.trimStart().startsWith("-");
  if (data === "-") {
    // The sign can be typed anywhere; over a whole selection it starts a new value.
    raw = raw.slice(0, at - 1) + raw.slice(at);
    at -= 1;
    negative = allowNegative && (!/\d/.test(raw) || !previous.startsWith("-"));
  }
  if (data === "," || data === ".") {
    // Either key is the separator, whatever the keyboard has; a second one is ignored.
    const before = raw.slice(0, at - 1);
    const after = raw.slice(at);
    const repeated = before.includes(decimal) || after.includes(decimal);
    raw = before + (repeated ? "" : decimal) + after;
    if (repeated) at -= 1;
  }
  let left = significant(raw.slice(0, at), decimal);
  let right = significant(raw.slice(at), decimal);
  // Only a thousands separator was deleted: what the person meant is the digit beside it.
  if (
    inputType?.startsWith("deleteContent") &&
    raw.length < previous.length &&
    left + right === significant(previous, decimal) &&
    previous.startsWith("-") === raw.startsWith("-")
  ) {
    if (inputType === "deleteContentForward") right = right.slice(1);
    else left = left.slice(0, -1);
  }
  const [whole = "", ...rest] = (left + right).split(decimal);
  let integer = whole;
  const hasDecimal = rest.length > 0;
  let shift = 0;
  if (hasDecimal && !integer) {
    integer = "0";
    shift = 1;
  }
  const trimmed = integer.replace(/^0+(?=\d)/, "");
  shift -= integer.length - trimmed.length;
  const digits =
    trimmed + (hasDecimal ? decimal + rest.join("").slice(0, 2) : "");
  const text = `${negative ? "-" : ""}${digits.replace(
    trimmed,
    trimmed.replace(/\B(?=(\d{3})+$)/g, decimal === "," ? "." : ","),
  )}`;
  let keep = Math.max(0, left.length + shift);
  let caret = negative ? 1 : 0;
  while (keep > 0 && caret < text.length) {
    if (/\d/.test(text[caret]!) || text[caret] === decimal) keep -= 1;
    caret += 1;
  }
  return { text, caret };
}

/** A pasted value keeps its monetary meaning, with or without a separator. */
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

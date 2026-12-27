/** The one minus of every displayed value: U+2212, as wide as the plus. Inputs and files keep "-". */
export const withMinusSign = (text: string) => text.replace("-", "\u2212");

/**
 * Thousands of a whole number written as text. It never becomes a number, which would lose digits,
 * nor a BigInt, which the app's engine (Hermes) does not format.
 */
export function groupDigits(integer: string, locale: string) {
  const separator =
    new Intl.NumberFormat(locale)
      .formatToParts(1_000_000)
      .find((part) => part.type === "group")?.value ?? "";
  return integer
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+$)/g, separator);
}

/** Format decimal strings without converting monetary values to Number. BRL unless stated. */
export function formatMoney(value: string, locale: string, currency = "BRL") {
  const negative = value.startsWith("-");
  const [integer = "0", fraction = "00"] = value.replace(/^-/, "").split(".");
  const grouped = groupDigits(integer, locale);
  let replaced = false;
  return new Intl.NumberFormat(locale, { style: "currency", currency })
    .formatToParts(negative ? -1 : 1)
    .map((part) => {
      if (part.type === "integer") {
        if (replaced) return "";
        replaced = true;
        return grouped;
      }
      if (part.type === "group") return "";
      if (part.type === "fraction") return fraction.padEnd(2, "0");
      return part.type === "minusSign" ? "\u2212" : part.value;
    })
    .join("");
}

/** Exact decimal string, for display, in the viewer's locale, without converting it to Number. */
export function formatDecimal(value: string, locale: string) {
  const negative = value.startsWith("-");
  const [integer = "0", fraction = ""] = value.replace(/^-/, "").split(".");
  const grouped = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(BigInt(integer));
  const separator =
    new Intl.NumberFormat(locale)
      .formatToParts(1.5)
      .find((part) => part.type === "decimal")?.value ?? ".";
  return `${negative ? "\u2212" : ""}${grouped}${fraction ? `${separator}${fraction}` : ""}`;
}

/** "1 vira 2": corporate event factors in words, as the message keys phrase them. */
export function eventEffectKey(from: string) {
  return /^1(\.0+)?$/.test(from)
    ? ("eventEffectOne" as const)
    : ("eventEffectMany" as const);
}

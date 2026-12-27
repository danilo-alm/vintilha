/**
 * `Intl.NumberFormat.formatToParts` for an engine that only has `format`: the written number is
 * read back. `decimal` is the separator of the locale.
 */
export function numberParts(
  text: string,
  decimal: string,
): Intl.NumberFormatPart[] {
  const parts: Intl.NumberFormatPart[] = [];
  let fraction = false;
  // Digits, a separator between digits, a sign, or a run of anything else.
  for (const [value] of text.matchAll(
    /\d+|(?<=\d)\D(?=\d)|[-\u2212+]|\s+|[^\d\s\-\u2212+]+/g,
  )) {
    if (/^\d/.test(value))
      parts.push({ type: fraction ? "fraction" : "integer", value });
    else if (/^[-\u2212]$/.test(value))
      parts.push({ type: "minusSign", value });
    else if (value === "+") parts.push({ type: "plusSign", value });
    else if (value === decimal) {
      fraction = true;
      parts.push({ type: "decimal", value });
    } else if (
      /^[.,'\u2019\u00a0\u202f ]$/.test(value) &&
      isBetween(text, parts)
    )
      parts.push({ type: "group", value });
    else if (/^\s+$/.test(value)) parts.push({ type: "literal", value });
    else if (value === "%") parts.push({ type: "percentSign", value });
    else parts.push({ type: "currency", value });
  }
  return parts;
}

/** Whether what was read so far ends in digits and digits follow: the place of a separator. */
function isBetween(text: string, parts: readonly Intl.NumberFormatPart[]) {
  const read = parts.reduce((length, part) => length + part.value.length, 0);
  return /\d/.test(text[read - 1] ?? "") && /\d/.test(text[read + 1] ?? "");
}

const decimals = new Map<string, string>();
export function decimalOf(locale: string) {
  let known = decimals.get(locale);
  if (!known) {
    known = new Intl.NumberFormat(locale).format(1.5).replace(/\d/g, "");
    decimals.set(locale, known);
  }
  return known;
}

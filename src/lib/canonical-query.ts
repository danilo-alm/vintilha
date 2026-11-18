/** A query string with empty values dropped and parameters in a stable order. */
export function canonicalQuery(query: string, preserveEmpty = false) {
  const entries = [...new URLSearchParams(query)]
    .filter(([, value]) => preserveEmpty || value !== "")
    .sort(
      ([aKey, aValue], [bKey, bValue]) =>
        (aKey < bKey ? -1 : aKey > bKey ? 1 : 0) ||
        (aValue < bValue ? -1 : aValue > bValue ? 1 : 0),
    );
  return new URLSearchParams(entries).toString();
}

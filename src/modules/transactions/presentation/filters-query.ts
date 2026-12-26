import { uncategorizedCategory, type Filters } from "../contracts/validation";

/** Filters as URL parameters. Several accounts become one repeated `accountIds` parameter. */
export function filtersQuery(filters: Filters | Record<string, unknown>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (Array.isArray(value))
      for (const item of value) query.append(key, String(item));
    else if (value !== undefined && value !== null && value !== "")
      query.set(key, String(value));
  return query;
}

/** Reverse of `filtersQuery`: keeps repeated account parameters as a list. */
export function filtersFromQuery(params: URLSearchParams) {
  const accountIds = params.getAll("accountIds");
  return {
    ...Object.fromEntries([...params].filter(([key]) => key !== "accountIds")),
    ...(accountIds.length ? { accountIds } : {}),
  };
}

/** A page's `searchParams` as a query: repeated keys are kept, empty form fields are dropped. */
export function pageQuery(
  input: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input))
    for (const item of Array.isArray(value) ? value : value ? [value] : [])
      if (item !== "") query.append(key, item);
  return query;
}

/** The records of a category or tag; without one, those that still have no category. */
export function labelHref(label?: { id: string; type: "category" | "tag" }) {
  const query = filtersQuery(
    label?.type === "tag"
      ? { tagId: label.id }
      : { categoryId: label?.id ?? uncategorizedCategory },
  );
  return `/app/transactions?${query}`;
}

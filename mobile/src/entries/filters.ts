import { pageQuery } from "@/modules/transactions/presentation/filters-query";

/** Every filter an address of the movements may carry, in the order they are shown. */
export const filterKeys = [
  "accountId",
  "institutionId",
  "kind",
  "status",
  "categoryId",
  "tagId",
  "origin",
  "from",
  "to",
  "min",
  "max",
  "q",
] as const;
export type FilterKey = (typeof filterKeys)[number];
const addressKeys = [...filterKeys, "accountIds", "period"] as const;

type RouteParams = Record<string, string | string[] | undefined>;

/** The address the route was opened with; anything that is not a filter is left out. */
export const addressOf = (params: RouteParams) =>
  pageQuery(Object.fromEntries(addressKeys.map((key) => [key, params[key]])));

/** The filters as parameters of the route: the ones that are gone are cleared, not kept. */
export function routeParams(query: URLSearchParams): RouteParams {
  const some = addressKeys.some((key) => query.get(key));
  return Object.fromEntries(
    addressKeys.map((key) => {
      if (key === "accountIds") {
        const ids = query.getAll(key).filter(Boolean);
        return [key, ids.length ? ids : undefined];
      }
      // Without any filter the address would mean the current month.
      if (key === "period") return [key, some ? undefined : "all"];
      return [key, query.get(key) || undefined];
    }),
  );
}

export interface FilterChoice {
  query: string;
  onApply: (query: URLSearchParams) => void;
}
/** What the sheet of filters starts from. Routes only carry text, and this has a function. */
let offered: FilterChoice | null = null;
export const offerFilters = (choice: FilterChoice) => {
  offered = choice;
};
export const offeredFilters = () => offered;

import type { Filters } from "../application/validation";

export const accountViews = [
  "all",
  "income",
  "expense",
  "transfer",
  "pending",
] as const;
export type AccountView = (typeof accountViews)[number];

export function normalizeAccountView(input: unknown): AccountView {
  return accountViews.includes(input as AccountView)
    ? (input as AccountView)
    : "all";
}

export function accountViewFilter(
  view: AccountView,
): Pick<Filters, "kind" | "status"> {
  if (view === "pending") return { status: "pending" };
  return view === "all" ? {} : { kind: view };
}

export function accountHistoryQuery(
  accountId: string,
  view: AccountView,
): string {
  return new URLSearchParams({
    accountId,
    ...accountViewFilter(view),
    fromAccountId: accountId,
    accountView: view,
  }).toString();
}

/** Build only internal routes, from an ID in the already authorized account list. */
export function transactionBackTarget(
  query: URLSearchParams,
  accounts: readonly { id: string }[],
): string {
  const origin = query.get("fromAccountId");
  if (
    query.getAll("fromAccountId").length === 1 &&
    origin &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(origin) &&
    accounts.some((account) => account.id === origin)
  ) {
    const view = normalizeAccountView(query.get("accountView"));
    return `/app/accounts/${encodeURIComponent(origin)}${view === "all" ? "" : `?view=${view}`}`;
  }
  const filters = new URLSearchParams(query);
  filters.delete("fromAccountId");
  filters.delete("accountView");
  const suffix = filters.toString();
  return `/app/transactions${suffix ? `?${suffix}` : ""}`;
}

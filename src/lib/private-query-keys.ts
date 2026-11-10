/** Browser-only private data. Every key includes the authorized resource and its parameters. */
export const privateQueryKeys = {
  ledger: (query: string) =>
    ["private", "ledger", "query", canonicalQuery(query)] as const,
  ledgerLabels: ["private", "ledger", "labels"] as const,
  ledgerViews: ["private", "ledger", "views"] as const,
  balances: ["private", "balances"] as const,
  accounts: ["private", "accounts"] as const,
  cards: (month: string) => ["private", "cards", month] as const,
  imports: ["private", "imports"] as const,
  overview: (query: string) =>
    ["private", "overview", canonicalQuery(query)] as const,
  planning: ["private", "planning"] as const,
};

export function canonicalQuery(query: string) {
  const entries = [...new URLSearchParams(query)]
    .filter(([, value]) => value !== "")
    .sort(
      ([aKey, aValue], [bKey, bValue]) =>
        (aKey < bKey ? -1 : aKey > bKey ? 1 : 0) ||
        (aValue < bValue ? -1 : aValue > bValue ? 1 : 0),
    );
  return new URLSearchParams(entries).toString();
}

/** A confirmed write can affect every filter, currency conversion, and derived total. */
export function privateMutationResources(
  path: string,
  method: string,
  body?: unknown,
) {
  const verb = method.toUpperCase();
  if (verb === "GET") return [];
  const pathname = new URL(path, "http://localhost").pathname;
  if (pathname === "/api/ledger/batch/preview") return [];
  if (
    /^\/api\/imports\/preview$/.test(pathname) ||
    /^\/api\/cards\/[^/]+\/terms-preview$/.test(pathname)
  )
    return [];
  if (
    pathname === "/api/imports/operations" &&
    (!body ||
      typeof body !== "object" ||
      !("apply" in body) ||
      body.apply !== true)
  )
    return [];
  if (
    /^\/api\/ledger\/(entries|transfers|batch|rates|labels|rules)(\/|$)/.test(
      pathname,
    ) ||
    /^\/api\/accounts(\/|$)/.test(pathname) ||
    /^\/api\/reconciliations(\/|$)/.test(pathname) ||
    /^\/api\/imports(\/|$)/.test(pathname) ||
    /^\/api\/external\/connections(\/|$)/.test(pathname) ||
    /^\/api\/open-finance\/[^/]+\/(confirm|sync)$/.test(pathname) ||
    /^\/api\/sharing\/[^/]+\/settle$/.test(pathname) ||
    /^\/api\/cards\/[^/]+\/payments$/.test(pathname) ||
    /^\/api\/planning\/recurrences\/[^/]+\/pay$/.test(pathname)
  ) {
    const resources = [
      "ledger",
      "balances",
      "accounts",
      "overview",
      "planning",
    ];
    const action =
      body && typeof body === "object" && "action" in body
        ? body.action
        : undefined;
    if (
      /^\/api\/imports(\/|$)/.test(pathname) ||
      /^\/api\/open-finance\/[^/]+\/sync$/.test(pathname) ||
      (verb === "PATCH" &&
        /^\/api\/accounts\/[^/]+$/.test(pathname) &&
        action === "edit")
    )
      resources.push("imports");
    if (
      /^\/api\/cards\/[^/]+\/payments$/.test(pathname) ||
      /^\/api\/accounts(\/|$)/.test(pathname) ||
      /^\/api\/ledger\/entries(\/|$)/.test(pathname) ||
      /^\/api\/imports(\/|$)/.test(pathname) ||
      /^\/api\/open-finance\/[^/]+\/(confirm|sync)$/.test(pathname)
    )
      resources.push("cards");
    return resources;
  }
  if (/^\/api\/planning(\/|$)/.test(pathname))
    return ["planning", "overview"] as const;
  const action =
    body && typeof body === "object" && "action" in body
      ? body.action
      : undefined;
  if (
    verb === "PATCH" &&
    /^\/api\/cards\/[^/]+$/.test(pathname) &&
    action === "edit"
  )
    return ["cards", "imports"] as const;
  if (/^\/api\/cards(\/|$)/.test(pathname)) return ["cards"] as const;
  return [];
}

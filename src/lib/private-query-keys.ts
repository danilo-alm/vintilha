/** Browser-only private data. Every key includes the authorized resource and its parameters. */
export const privateQueryKeys = {
  ledger: (query: string) =>
    ["private", "ledger", "query", canonicalQuery(query)] as const,
  ledgerLabels: ["private", "ledger", "labels"] as const,
  ledgerViews: ["private", "ledger", "views"] as const,
  balances: ["private", "balances"] as const,
  accounts: ["private", "accounts"] as const,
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
export function privateMutationResources(path: string, method: string) {
  if (method.toUpperCase() === "GET") return [];
  const pathname = new URL(path, "http://localhost").pathname;
  if (pathname === "/api/ledger/batch/preview") return [];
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
  )
    return ["ledger", "balances", "accounts", "overview", "planning"] as const;
  if (/^\/api\/planning(\/|$)/.test(pathname))
    return ["planning", "overview"] as const;
  return [];
}

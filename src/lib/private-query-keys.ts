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
    ["private", "overview", canonicalQuery(query, true)] as const,
  planning: ["private", "planning"] as const,
  planningSummary: ["private", "planning", "summary"] as const,
  planningPage: (section: string, query: string) =>
    [
      "private",
      "planning",
      "page",
      section,
      canonicalQuery(query, true),
    ] as const,
  investmentsHome: ["private", "investments", "home"] as const,
  investmentsNetWorth: ["private", "investments", "net-worth"] as const,
};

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
    /^\/api\/cards\/[^/]+\/terms-preview$/.test(pathname) ||
    pathname === "/api/planning/scenarios/run"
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
  // Saved views and attachments change no amounts: refresh only what lists them.
  if (/^\/api\/ledger\/views(\/|$)/.test(pathname))
    return ["ledger/views"] as const;
  if (
    /^\/api\/ledger\/entries\/[^/]+\/attachments$/.test(pathname) ||
    /^\/api\/attachments\/[^/]+$/.test(pathname)
  )
    return ["ledger/detail"] as const;
  if (/^\/api\/ledger\/rules(\/|$)/.test(pathname))
    return /^\/api\/ledger\/rules\/[^/]+\/apply$/.test(pathname)
      ? ([
          "ledger",
          "overview",
          "planning",
          "accounts/detail",
          "balances/reconciliation",
        ] as const)
      : [];
  if (/^\/api\/ledger\/labels(\/|$)/.test(pathname))
    return [
      "ledger",
      "overview",
      "planning",
      "accounts/detail",
      "cards/detail",
      "balances/reconciliation",
    ] as const;
  if (
    /^\/api\/ledger\/(entries|transfers|batch|rates)(\/|$)/.test(pathname) ||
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
    const accountIdentityWrite =
      (pathname === "/api/accounts" && verb === "POST") ||
      (pathname === "/api/accounts/order" && verb === "PUT") ||
      (verb === "PATCH" &&
        /^\/api\/accounts\/[^/]+$/.test(pathname) &&
        (action === "edit" || action === "archive"));
    if (
      /^\/api\/ledger\/(entries|transfers|batch|rates)(\/|$)/.test(pathname) ||
      /^\/api\/imports(\/|$)/.test(pathname) ||
      /^\/api\/open-finance\/[^/]+\/(confirm|sync)$/.test(pathname) ||
      /^\/api\/sharing\/[^/]+\/settle$/.test(pathname) ||
      /^\/api\/cards\/[^/]+\/payments$/.test(pathname) ||
      /^\/api\/planning\/recurrences\/[^/]+\/pay$/.test(pathname) ||
      /^\/api\/reconciliations\/[^/]+\/adjust$/.test(pathname)
    )
      resources.push("reports");
    if (/^\/api\/sharing(\/|$)/.test(pathname) || accountIdentityWrite)
      resources.push("sharing");
    resources.push("investments/net-worth");
    if (
      /^\/api\/ledger\/(entries|batch)(\/|$)/.test(pathname) ||
      /^\/api\/imports(\/|$)/.test(pathname) ||
      /^\/api\/planning\/recurrences\/[^/]+\/pay$/.test(pathname) ||
      /^\/api\/sharing\/[^/]+\/settle$/.test(pathname) ||
      accountIdentityWrite
    )
      resources.push("investments/asset");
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
    if (
      (pathname === "/api/imports/operations" &&
        body &&
        typeof body === "object" &&
        "apply" in body &&
        body.apply === true) ||
      /^\/api\/open-finance\/[^/]+\/(confirm|sync)$/.test(pathname)
    )
      resources.push("investments");
    return resources;
  }
  if (/^\/api\/planning\/(scenarios|envelopes)(\/|$)/.test(pathname))
    return ["planning"] as const;
  if (/^\/api\/planning(\/|$)/.test(pathname))
    return ["planning", "overview"] as const;
  if (/^\/api\/investments(\/|$)/.test(pathname))
    return ["investments", "overview"] as const;
  if (/^\/api\/sharing(\/|$)/.test(pathname)) return ["sharing"] as const;
  if (/^\/api\/reports(\/|$)/.test(pathname)) return ["reports"] as const;
  if (pathname === "/api/review/dismiss") return ["overview"] as const;
  const action =
    body && typeof body === "object" && "action" in body
      ? body.action
      : undefined;
  if (
    verb === "PATCH" &&
    /^\/api\/cards\/[^/]+$/.test(pathname) &&
    action === "edit"
  )
    return [
      "cards",
      "imports",
      "planning",
      "overview",
      "investments/net-worth",
    ] as const;
  if (/^\/api\/cards(\/|$)/.test(pathname))
    return ["cards", "planning", "overview", "investments/net-worth"] as const;
  return [];
}

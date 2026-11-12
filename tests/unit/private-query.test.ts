import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  canonicalQuery,
  privateMutationResources,
  privateQueryKeys,
} from "@/lib/private-query-keys";
import { invalidatePrivateMutation } from "@/lib/private-query";

describe("private browser query cache", () => {
  it("keys ledger data by all filters, including repeated account ids", () => {
    expect(canonicalQuery("status=posted&accountIds=b&accountIds=a")).toBe(
      "accountIds=a&accountIds=b&status=posted",
    );
    expect(
      canonicalQuery("q=mercado&kind=&status=&from=&to=&accountIds=a"),
    ).toBe("accountIds=a&q=mercado");
    expect(privateQueryKeys.ledger("accountIds=a&status=posted")).not.toEqual(
      privateQueryKeys.ledger("accountIds=b&status=posted"),
    );
    expect(privateQueryKeys.ledger("month=2026-10")).not.toEqual(
      privateQueryKeys.ledger("month=2026-11"),
    );
  });

  it("uses a stable key for the combined imports collection", () => {
    expect(privateQueryKeys.imports).toEqual(["private", "imports"]);
  });

  it("keys the Cards collection by its selected month", () => {
    expect(privateQueryKeys.cards("2026-11")).toEqual([
      "private",
      "cards",
      "2026-11",
    ]);
    expect(privateQueryKeys.cards("2026-11")).not.toEqual(
      privateQueryKeys.cards("2026-12"),
    );
  });

  it("uses a dedicated planning summary key under the planning invalidation scope", () => {
    expect(privateQueryKeys.planningSummary).toEqual([
      "private",
      "planning",
      "summary",
    ]);
  });

  it("keys planning subpages by every result filter and invalidates the whole planning prefix after writes", async () => {
    expect(
      privateQueryKeys.planningPage("budgets", "month=2026-10"),
    ).not.toEqual(privateQueryKeys.planningPage("budgets", "month=2026-11"));
    expect(
      privateQueryKeys.planningPage("envelopes", "month=2026-11"),
    ).not.toEqual(privateQueryKeys.planningPage("budgets", "month=2026-11"));
    expect(
      privateQueryKeys.planningPage("agenda", "view=calendar&month=2026-11"),
    ).not.toEqual(
      privateQueryKeys.planningPage("agenda", "view=list&month=2026-11"),
    );
    expect(
      privateQueryKeys.planningPage(
        "projection",
        "reserve=no&until=2026-12-10",
      ),
    ).not.toEqual(
      privateQueryKeys.planningPage("projection", "until=2026-12-10"),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData(
      privateQueryKeys.planningPage("budgets", "month=2026-11"),
      { synthetic: true },
    );
    client.setQueryData(
      privateQueryKeys.planningPage("agenda", "view=calendar"),
      { synthetic: true },
    );
    await invalidatePrivateMutation(
      client,
      "/api/planning/scenarios/run",
      "POST",
    );
    expect(client.getQueryCache().getAll()).toHaveLength(2);
    await invalidatePrivateMutation(client, "/api/planning/goals", "POST");
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    client.setQueryData(privateQueryKeys.planningPage("goals", ""), {
      synthetic: true,
    });
    await invalidatePrivateMutation(
      client,
      "/api/cards/synthetic-id/charges",
      "POST",
    );
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("keeps unrelated overview, balance and account queries after planning drafts and ledger rules", async () => {
    for (const [path, method] of [
      ["/api/planning/scenarios", "POST"],
      ["/api/planning/scenarios/synthetic-id", "PATCH"],
      ["/api/planning/envelopes", "POST"],
      ["/api/planning/envelopes/synthetic-id", "PATCH"],
    ] as const)
      expect(privateMutationResources(path, method)).toEqual(["planning"]);
    expect(
      privateMutationResources("/api/planning/scenarios/run", "POST"),
    ).toEqual([]);
    expect(privateMutationResources("/api/ledger/rules", "POST")).toEqual([]);
    expect(
      privateMutationResources("/api/ledger/rules/synthetic-id", "PATCH"),
    ).toEqual([]);
    expect(privateMutationResources("/api/ledger/labels", "PATCH")).toEqual([
      "ledger",
      "overview",
      "planning",
      "accounts/detail",
      "cards/detail",
      "balances/reconciliation",
    ]);
    expect(
      privateMutationResources("/api/ledger/rules/synthetic-id/apply", "POST"),
    ).toEqual([
      "ledger",
      "overview",
      "planning",
      "accounts/detail",
      "balances/reconciliation",
    ]);
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    const keys = [
      privateQueryKeys.ledger("status=posted"),
      privateQueryKeys.overview("month=2026-11"),
      privateQueryKeys.planningSummary,
      privateQueryKeys.balances,
      privateQueryKeys.accounts,
    ];
    for (const key of keys) client.setQueryData(key, { synthetic: true });
    await invalidatePrivateMutation(client, "/api/ledger/rules", "POST");
    expect(client.getQueryCache().getAll()).toHaveLength(keys.length);
    await invalidatePrivateMutation(client, "/api/planning/scenarios", "POST");
    expect(
      client.getQueryData(privateQueryKeys.planningSummary),
    ).toBeUndefined();
    expect(
      client.getQueryData(privateQueryKeys.overview("month=2026-11")),
    ).toEqual({ synthetic: true });
    client.setQueryData(privateQueryKeys.planningSummary, { synthetic: true });
    await invalidatePrivateMutation(
      client,
      "/api/ledger/rules/synthetic-id/apply",
      "POST",
    );
    expect(
      client.getQueryData(privateQueryKeys.ledger("status=posted")),
    ).toBeUndefined();
    expect(
      client.getQueryData(privateQueryKeys.overview("month=2026-11")),
    ).toBeUndefined();
    expect(
      client.getQueryData(privateQueryKeys.planningSummary),
    ).toBeUndefined();
    expect(client.getQueryData(privateQueryKeys.balances)).toEqual({
      synthetic: true,
    });
    expect(client.getQueryData(privateQueryKeys.accounts)).toEqual({
      synthetic: true,
    });

    const accountDetail = [
      "private",
      "accounts",
      "detail",
      "synthetic-account",
      "all",
    ] as const;
    const cardDetail = [
      "private",
      "cards",
      "detail",
      "synthetic-card",
    ] as const;
    const reconciliationDetail = [
      "private",
      "balances",
      "reconciliation",
      "synthetic-reconciliation",
    ] as const;
    for (const key of [accountDetail, cardDetail, reconciliationDetail])
      client.setQueryData(key, { synthetic: "detail" });
    await invalidatePrivateMutation(client, "/api/ledger/labels", "PATCH");
    for (const key of [accountDetail, cardDetail, reconciliationDetail])
      expect(client.getQueryData(key)).toBeUndefined();
    expect(client.getQueryData(privateQueryKeys.accounts)).toEqual({
      synthetic: true,
    });
    expect(client.getQueryData(privateQueryKeys.balances)).toEqual({
      synthetic: true,
    });
  });

  it("keys the overview by month and every account filter, including invalid empty values", () => {
    expect(
      privateQueryKeys.overview("month=2026-11&accountIds=b&accountIds=a"),
    ).toEqual(
      privateQueryKeys.overview("accountIds=a&month=2026-11&accountIds=b"),
    );
    expect(privateQueryKeys.overview("month=2026-11")).not.toEqual(
      privateQueryKeys.overview("month=2026-10"),
    );
    expect(privateQueryKeys.overview("accountIds=a")).not.toEqual(
      privateQueryKeys.overview("accountIds=b"),
    );
    expect(privateQueryKeys.overview("accountIds=")).not.toEqual(
      privateQueryKeys.overview(""),
    );
  });

  it("discards inactive financial aggregates and every ledger filter after a confirmed movement", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    for (const key of [
      privateQueryKeys.ledger("status=posted"),
      privateQueryKeys.ledger("status=pending"),
      privateQueryKeys.balances,
      privateQueryKeys.accounts,
      privateQueryKeys.cards("2026-11"),
      privateQueryKeys.overview("month=2026-11"),
      privateQueryKeys.planningSummary,
    ])
      client.setQueryData(key, { synthetic: true });
    await invalidatePrivateMutation(client, "/api/ledger/entries", "POST");
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("does not invalidate on GET or a batch preview", () => {
    expect(privateMutationResources("/api/ledger/entries", "GET")).toEqual([]);
    expect(
      privateMutationResources("/api/ledger/batch/preview", "POST"),
    ).toEqual([]);
  });

  it("invalidates the same aggregates when an account reference changes", () => {
    expect(
      privateMutationResources("/api/accounts/synthetic-id/balance", "PUT"),
    ).toEqual([
      "ledger",
      "balances",
      "accounts",
      "overview",
      "planning",
      "investments/net-worth",
      "cards",
    ]);
  });

  it("covers server-created movements from card and planning flows", () => {
    for (const path of [
      "/api/cards/synthetic-id/payments",
      "/api/planning/recurrences/synthetic-id/pay",
      "/api/sharing/synthetic-id/settle",
      "/api/open-finance/synthetic-id/confirm",
      "/api/open-finance/synthetic-id/sync",
    ])
      expect(privateMutationResources(path, "POST")).toContain("balances");
    expect(
      privateMutationResources("/api/cards/synthetic-id/payments", "POST"),
    ).toContain("cards");
    expect(
      privateMutationResources(
        "/api/open-finance/synthetic-id/confirm",
        "POST",
      ),
    ).toContain("cards");
    expect(privateMutationResources("/api/cards", "POST")).toEqual([
      "cards",
      "planning",
      "overview",
      "investments/net-worth",
    ]);
    expect(
      privateMutationResources("/api/cards/synthetic-id/charges", "POST"),
    ).toEqual(["cards", "planning", "overview", "investments/net-worth"]);
    expect(
      privateMutationResources("/api/cards/synthetic-id", "PATCH", {
        action: "archive",
      }),
    ).toEqual(["cards", "planning", "overview", "investments/net-worth"]);
  });

  it("invalidates import batches and changed destination identities", () => {
    expect(privateMutationResources("/api/imports", "POST")).toEqual(
      expect.arrayContaining(["imports", "ledger"]),
    );
    expect(
      privateMutationResources("/api/imports/synthetic-id", "PATCH"),
    ).toContain("imports");
    expect(
      privateMutationResources("/api/accounts/synthetic-id", "PATCH"),
    ).not.toContain("imports");
    expect(
      privateMutationResources("/api/accounts/synthetic-id", "PATCH", {
        action: "edit",
      }),
    ).toContain("imports");
    expect(
      privateMutationResources("/api/accounts/synthetic-id", "PATCH", {
        action: "archive",
      }),
    ).not.toContain("imports");
    expect(
      privateMutationResources("/api/cards/synthetic-id", "PATCH", {
        action: "edit",
      }),
    ).toEqual([
      "cards",
      "imports",
      "planning",
      "overview",
      "investments/net-worth",
    ]);
    expect(
      privateMutationResources("/api/cards/synthetic-id/charges", "POST"),
    ).toEqual(["cards", "planning", "overview", "investments/net-worth"]);
    expect(
      privateMutationResources("/api/cards/synthetic-id/payments", "POST"),
    ).not.toContain("imports");
    expect(
      privateMutationResources("/api/cards/synthetic-id/terms-preview", "POST"),
    ).toEqual([]);
    expect(
      privateMutationResources("/api/planning/scenarios/run", "POST"),
    ).toEqual([]);
    expect(privateMutationResources("/api/imports/preview", "POST")).toEqual(
      [],
    );
    expect(
      privateMutationResources("/api/imports/operations", "POST", {
        apply: false,
      }),
    ).toEqual([]);
    expect(
      privateMutationResources("/api/imports/operations", "POST", {
        apply: true,
      }),
    ).toContain("imports");
    expect(
      privateMutationResources("/api/imports/operations", "POST", {
        apply: true,
      }),
    ).toContain("investments");
    expect(
      privateMutationResources("/api/imports/operations", "POST", {
        apply: false,
      }),
    ).not.toContain("investments");
    expect(
      privateMutationResources("/api/open-finance/synthetic-id/sync", "POST"),
    ).toContain("imports");
    expect(
      privateMutationResources("/api/open-finance/synthetic-id/sync", "POST"),
    ).toContain("investments");
  });

  it("leaves open-finance previews out of financial invalidation", () => {
    expect(
      privateMutationResources(
        "/api/open-finance/synthetic-id/preview",
        "POST",
      ),
    ).toEqual([]);
  });

  it("refreshes overview after investment records and review dismissal, not read-only previews", () => {
    expect(privateMutationResources("/api/investments/assets", "POST")).toEqual(
      ["investments", "overview"],
    );
    expect(
      privateMutationResources("/api/investments/market-quotes", "POST"),
    ).toEqual(["investments", "overview"]);
    expect(
      privateMutationResources(
        "/api/investments/assets/synthetic-id/market",
        "GET",
      ),
    ).toEqual([]);
    expect(
      privateMutationResources("/api/investments/portfolio", "GET"),
    ).toEqual([]);
    expect(privateMutationResources("/api/review/dismiss", "POST")).toEqual([
      "overview",
    ]);
    expect(privateMutationResources("/api/review", "GET")).toEqual([]);
  });

  it("refreshes investment positions when Open Finance confirms operations", () => {
    expect(
      privateMutationResources(
        "/api/open-finance/synthetic-id/confirm",
        "POST",
      ),
    ).toContain("investments");
  });

  it("refreshes only net worth, not the portfolio, after balance and card debt writes", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    for (const path of [
      "/api/ledger/entries",
      "/api/accounts/synthetic-id/balance",
      "/api/cards/synthetic-id/charges",
      "/api/cards/synthetic-id/payments",
      "/api/sharing/synthetic-id/settle",
    ]) {
      client.setQueryData(privateQueryKeys.investmentsHome, {
        synthetic: "portfolio",
      });
      client.setQueryData(privateQueryKeys.investmentsNetWorth, {
        synthetic: "worth",
      });
      await invalidatePrivateMutation(client, path, "POST");
      expect(client.getQueryData(privateQueryKeys.investmentsHome)).toEqual({
        synthetic: "portfolio",
      });
      expect(
        client.getQueryData(privateQueryKeys.investmentsNetWorth),
      ).toBeUndefined();
    }
    expect(
      privateMutationResources("/api/cards/synthetic-id/terms-preview", "POST"),
    ).toEqual([]);
  });

  it("refreshes private detail prefixes after confirmed sharing, reconciliation and report writes", () => {
    expect(
      privateMutationResources("/api/sharing/synthetic-id/settle", "POST"),
    ).toContain("sharing");
    expect(
      privateMutationResources("/api/sharing/synthetic-id", "DELETE"),
    ).toContain("sharing");
    expect(
      privateMutationResources(
        "/api/reconciliations/synthetic-id/close",
        "POST",
      ),
    ).toContain("balances");
    expect(privateMutationResources("/api/ledger/entries", "POST")).toContain(
      "reports",
    );
    expect(
      privateMutationResources("/api/accounts/synthetic-id/balance", "PUT"),
    ).not.toContain("reports");
    expect(
      privateMutationResources("/api/ledger/labels", "POST"),
    ).not.toContain("reports");
    expect(
      privateMutationResources("/api/cards/synthetic-id/charges", "POST"),
    ).not.toContain("reports");
    expect(
      privateMutationResources("/api/reports/closings/synthetic-id", "DELETE"),
    ).toContain("reports");
  });

  it("refreshes investment credit suggestions and sharing accounts only after relevant writes", async () => {
    const assetKey = [
      "private",
      "investments",
      "asset",
      "synthetic-asset",
    ] as const;
    const sharingKey = ["private", "sharing", "synthetic-split"] as const;
    const homeKey = privateQueryKeys.investmentsHome;
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    for (const [path, method, body] of [
      ["/api/ledger/entries", "POST", undefined],
      ["/api/ledger/batch", "POST", undefined],
      ["/api/ledger/batch/synthetic-id/undo", "POST", undefined],
      ["/api/imports", "POST", undefined],
      ["/api/imports/synthetic-id", "PATCH", undefined],
      ["/api/planning/recurrences/synthetic-id/pay", "POST", undefined],
      ["/api/sharing/synthetic-id/settle", "POST", undefined],
    ] as const) {
      client.setQueryData(assetKey, { synthetic: "asset" });
      client.setQueryData(homeKey, { synthetic: "home" });
      await invalidatePrivateMutation(client, path, method, body);
      expect(client.getQueryData(assetKey)).toBeUndefined();
      expect(client.getQueryData(homeKey)).toEqual({ synthetic: "home" });
    }
    for (const [path, method, body] of [
      ["/api/accounts", "POST", undefined],
      ["/api/accounts/order", "PUT", undefined],
      ["/api/accounts/synthetic-id", "PATCH", { action: "edit" }],
      ["/api/accounts/synthetic-id", "PATCH", { action: "archive" }],
    ] as const) {
      client.setQueryData(assetKey, { synthetic: "asset" });
      client.setQueryData(sharingKey, { synthetic: "sharing" });
      client.setQueryData(homeKey, { synthetic: "home" });
      await invalidatePrivateMutation(client, path, method, body);
      expect(client.getQueryData(assetKey)).toBeUndefined();
      expect(client.getQueryData(sharingKey)).toBeUndefined();
      expect(client.getQueryData(homeKey)).toEqual({ synthetic: "home" });
    }
    for (const [path, method] of [
      ["/api/cards/synthetic-id/charges", "POST"],
      ["/api/ledger/rates", "POST"],
      ["/api/accounts/synthetic-id/balance", "PUT"],
    ] as const) {
      client.setQueryData(assetKey, { synthetic: "asset" });
      await invalidatePrivateMutation(client, path, method);
      expect(client.getQueryData(assetKey)).toEqual({ synthetic: "asset" });
    }
  });

  it("refreshes cached saved views after creating or deleting one, without touching financial results", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    for (const [path, method] of [
      ["/api/ledger/views", "POST"],
      ["/api/ledger/views/synthetic-id", "DELETE"],
    ] as const) {
      client.setQueryData(privateQueryKeys.ledgerViews, [{ synthetic: true }]);
      client.setQueryData(privateQueryKeys.ledger("status=posted"), {
        synthetic: "ledger",
      });
      client.setQueryData(privateQueryKeys.balances, { synthetic: "balances" });
      await invalidatePrivateMutation(client, path, method, {});
      expect(client.getQueryData(privateQueryKeys.ledgerViews)).toBeUndefined();
      expect(
        client.getQueryData(privateQueryKeys.ledger("status=posted")),
      ).toEqual({ synthetic: "ledger" });
      expect(client.getQueryData(privateQueryKeys.balances)).toEqual({
        synthetic: "balances",
      });
    }
  });

  it("refreshes only movement details after attaching or removing a file", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    const detailKey = ["private", "ledger", "detail", "synthetic-entry", ""];
    for (const [path, method] of [
      ["/api/ledger/entries/synthetic-entry/attachments", "POST"],
      ["/api/attachments/synthetic-attachment", "DELETE"],
    ] as const) {
      client.setQueryData(detailKey, { synthetic: "detail" });
      client.setQueryData(privateQueryKeys.ledger("status=posted"), {
        synthetic: "ledger",
      });
      client.setQueryData(privateQueryKeys.balances, { synthetic: "balances" });
      client.setQueryData(privateQueryKeys.overview("month=2026-11"), {
        synthetic: "overview",
      });
      await invalidatePrivateMutation(client, path, method);
      expect(client.getQueryData(detailKey)).toBeUndefined();
      expect(
        client.getQueryData(privateQueryKeys.ledger("status=posted")),
      ).toEqual({ synthetic: "ledger" });
      expect(client.getQueryData(privateQueryKeys.balances)).toEqual({
        synthetic: "balances",
      });
      expect(
        client.getQueryData(privateQueryKeys.overview("month=2026-11")),
      ).toEqual({ synthetic: "overview" });
    }
  });

  it("maps every private write route to cached resources or a written exemption", () => {
    // Writes that change nothing any cached screen reads. A new route must be
    // mapped in privateMutationResources or justified here.
    const exempt: Record<string, string> = {
      "POST /api/cards/[id]/terms-preview": "read-only invoice preview",
      "POST /api/external/ask": "assistant answer, no stored financial data",
      "POST /api/external/suggest-category": "suggestion only",
      "POST /api/imports/preview": "read-only import preview",
      "POST /api/ledger/batch/preview": "read-only batch preview",
      "POST /api/ledger/rules":
        "rules change data only when applied (/apply is mapped); the rules screen is server-rendered",
      "PATCH /api/ledger/rules/[id]": "same as POST /api/ledger/rules",
      "DELETE /api/ledger/rules/[id]": "same as POST /api/ledger/rules",
      "POST /api/open-finance":
        "consent creation; the connections panel keeps its own state",
      "POST /api/open-finance/[id]/preview": "read-only consent preview",
      "POST /api/open-finance/[id]/refresh":
        "consent status only; data arrives through confirm/sync",
      "POST /api/open-finance/[id]/revoke":
        "stops future syncs; imported history stays unchanged",
      "POST /api/planning/scenarios/run": "read-only scenario simulation",
    };
    // Areas without browser-cached financial screens.
    const outside =
      /^\/api\/(auth|admin|access|tokens|notifications|mcp|v1|export)(\/|$)/;
    const root = join(process.cwd(), "src/app/api");
    const routes = (readdirSync(root, { recursive: true }) as string[]).filter(
      (file) => file.endsWith("route.ts"),
    );
    const unmapped: string[] = [];
    for (const file of routes) {
      const source = readFileSync(join(root, file), "utf8");
      const route =
        `/api/${file.replace(/\\/g, "/").replace(/\/?route\.ts$/, "")}`.replace(
          /\/$/,
          "",
        );
      if (outside.test(route)) continue;
      for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
        if (
          !new RegExp(`export (async function|const) ${method}\\b`).test(source)
        )
          continue;
        const name = `${method} ${route}`;
        const path = route.replace(/\[[^\]]+\]/g, "synthetic-id");
        const mapped = privateMutationResources(path, method, {
          apply: true,
          action: "edit",
        }).length;
        if (!mapped && !(name in exempt)) unmapped.push(name);
        if (mapped && name in exempt) unmapped.push(`stale exemption: ${name}`);
      }
    }
    expect(routes.length).toBeGreaterThan(50);
    expect(unmapped).toEqual([]);
  });
});

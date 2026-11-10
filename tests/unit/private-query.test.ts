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
      ["private", "planning", "budgets"],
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
    expect(privateMutationResources("/api/cards", "POST")).toEqual(["cards"]);
    expect(
      privateMutationResources("/api/cards/synthetic-id/charges", "POST"),
    ).toEqual(["cards"]);
    expect(
      privateMutationResources("/api/cards/synthetic-id", "PATCH", {
        action: "archive",
      }),
    ).toEqual(["cards"]);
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
    ).toEqual(["cards", "imports"]);
    expect(
      privateMutationResources("/api/cards/synthetic-id/payments", "POST"),
    ).not.toContain("imports");
    expect(
      privateMutationResources("/api/cards/synthetic-id/terms-preview", "POST"),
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
      privateMutationResources("/api/open-finance/synthetic-id/sync", "POST"),
    ).toContain("imports");
  });

  it("leaves open-finance previews out of financial invalidation", () => {
    expect(
      privateMutationResources(
        "/api/open-finance/synthetic-id/preview",
        "POST",
      ),
    ).toEqual([]);
  });
});

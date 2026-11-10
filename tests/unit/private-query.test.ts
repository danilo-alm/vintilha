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

  it("discards inactive financial aggregates and every ledger filter after a confirmed movement", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    for (const key of [
      privateQueryKeys.ledger("status=posted"),
      privateQueryKeys.ledger("status=pending"),
      privateQueryKeys.balances,
      privateQueryKeys.accounts,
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
    ).toEqual(["ledger", "balances", "accounts", "overview", "planning"]);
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

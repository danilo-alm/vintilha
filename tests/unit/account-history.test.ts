import { describe, expect, it } from "vitest";
import {
  accountHistoryQuery,
  accountViewFilter,
  normalizeAccountView,
  transactionBackTarget,
} from "@/modules/transactions/presentation/account-history";

const id = "11111111-1111-4111-8111-111111111111";
const accounts = [{ id }];

describe("account history navigation", () => {
  it.each([undefined, null, "bogus", "INCOME", ["income"], "//example.com"])(
    "defaults malformed view %j to all",
    (input) => expect(normalizeAccountView(input)).toBe("all"),
  );
  it.each(["income", "expense", "transfer"] as const)(
    "maps %s to a ledger kind filter",
    (view) =>
      expect(accountViewFilter(normalizeAccountView(view))).toEqual({
        kind: view,
      }),
  );
  it("uses status alone for pending and no filter for all", () => {
    expect(accountViewFilter("pending")).toEqual({ status: "pending" });
    expect(accountViewFilter("all")).toEqual({});
  });
  it.each(["all", "income", "expense", "transfer", "pending"] as const)(
    "returns to the authorized account and preserves view %s",
    (view) => {
      const query = new URLSearchParams(accountHistoryQuery(id, view));
      expect(query.get("accountId")).toBe(id);
      expect(transactionBackTarget(query, accounts)).toBe(
        `/app/accounts/${id}${view === "all" ? "" : `?view=${view}`}`,
      );
    },
  );
  it.each([
    "https://example.com",
    "//example.com",
    "../admin",
    `${id}/../../admin`,
    "22222222-2222-4222-8222-222222222222",
  ])(
    "rejects an invalid or unauthorized origin %s and preserves transaction filters",
    (origin) => {
      const query = new URLSearchParams({
        fromAccountId: origin,
        accountView: "expense",
        q: "synthetic + test",
        status: "pending",
      });
      expect(transactionBackTarget(query, accounts)).toBe(
        "/app/transactions?q=synthetic+%2B+test&status=pending",
      );
    },
  );
  it("rejects ambiguous origins and normalizes invalid views", () => {
    const query = new URLSearchParams(accountHistoryQuery(id, "income"));
    query.set("accountView", "https://example.com");
    expect(transactionBackTarget(query, accounts)).toBe(`/app/accounts/${id}`);
    query.append("fromAccountId", id);
    expect(transactionBackTarget(query, accounts)).toBe(
      `/app/transactions?accountId=${id}&kind=income`,
    );
  });
  it("keeps the existing transaction return filters", () => {
    expect(
      transactionBackTarget(
        new URLSearchParams(
          "accountId=synthetic&kind=transfer&from=2026-11-01",
        ),
        accounts,
      ),
    ).toBe(
      "/app/transactions?accountId=synthetic&kind=transfer&from=2026-11-01",
    );
    expect(transactionBackTarget(new URLSearchParams(), accounts)).toBe(
      "/app/transactions",
    );
  });
});

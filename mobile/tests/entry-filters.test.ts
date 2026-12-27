import { describe, expect, it } from "vitest";
import { addressOf, routeParams } from "~/entries/filters";

const account = "11111111-1111-4111-8111-111111111111";

describe("filters of the movements in the route", () => {
  it("reads only what is a filter", () => {
    const query = addressOf({ kind: "expense", accountId: account, x: "1" });
    expect(query.get("kind")).toBe("expense");
    expect(query.get("accountId")).toBe(account);
    expect(query.has("x")).toBe(false);
  });
  it("clears what is gone instead of keeping it", () => {
    const params = routeParams(new URLSearchParams({ kind: "income" }));
    expect(params).toMatchObject({ kind: "income" });
    expect(params).toHaveProperty("status", undefined);
    expect(params).toHaveProperty("period", undefined);
  });
  it("means the whole history when no filter is left", () => {
    expect(routeParams(new URLSearchParams()).period).toBe("all");
  });
});

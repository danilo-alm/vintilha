import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/overview/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (query = "", cookie?: string) =>
  new Request(`http://vintilha.test/api/overview/page${query}`, {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("GET /api/overview/page", () => {
  it("authorizes each tenant and forwards the month and all account filters", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { tenantId: cookie === "synthetic-a" ? "tenant-a" : "tenant-b" };
    });
    const page = vi.fn(async (cookie: string | undefined) => ({
      accounts: [
        {
          id: cookie === "synthetic-a" ? "account-a" : "account-b",
          nickname: "Conta sintética",
          currency: "BRL",
        },
      ],
      labels: [],
      data: null,
      monthly: [],
      balance: null,
    }));
    application.mockResolvedValue({
      access: { authorize },
      overview: { page },
    });

    const missing = await GET(request());
    expect(missing.status).toBe(401);
    expect(missing.headers.get("cache-control")).toBe("private, no-store");
    expect(page).not.toHaveBeenCalled();

    const a = await GET(
      request(
        "?month=2026-11&accountIds=account-a&accountId=account-b&accountIds=account-a",
        "synthetic-a",
      ),
    );
    const b = await GET(request("?month=2026-10", "synthetic-b"));
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.headers.get("cache-control")).toBe("private, no-store");
    expect(b.headers.get("cache-control")).toBe("private, no-store");
    expect((await a.json()).accounts[0].id).toBe("account-a");
    expect((await b.json()).accounts[0].id).toBe("account-b");
    expect(page.mock.calls).toEqual([
      [
        "synthetic-a",
        { month: "2026-11", accountIds: ["account-a", "account-b"] },
      ],
      ["synthetic-b", { month: "2026-10" }],
    ]);
    expect(authorize).toHaveBeenCalledWith("synthetic-a", "accounts:read");
    expect(authorize).toHaveBeenCalledWith("synthetic-b", "accounts:read");
  });
});

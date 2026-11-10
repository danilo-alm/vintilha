import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/accounts/balances/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request("http://vintilha.test/api/accounts/balances", {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("GET /api/accounts/balances", () => {
  it("requires the session and reads balances through the authorized use case", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
    });
    const summaries = vi.fn(async () => [
      { accountId: "synthetic-account", balance: "12.34" },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      balances: { summaries },
    });

    expect((await GET(request())).status).toBe(401);
    expect(summaries).not.toHaveBeenCalled();
    const response = await GET(request("synthetic-session=abc"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual([
      { accountId: "synthetic-account", balance: "12.34" },
    ]);
    expect(summaries).toHaveBeenCalledWith("synthetic-session=abc");
  });
});

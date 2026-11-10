import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/cards/collection/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request("http://vintilha.test/api/cards/collection?month=2026-11", {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("GET /api/cards/collection", () => {
  it("requires the session and returns only collection and active account fields", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
    });
    const collection = vi.fn(
      async (_cookie: string | undefined, input: unknown) => {
        expect(input).toEqual({ month: "2026-11" });
        return {
          overview: [{ card: { id: "synthetic-card" }, pending: [] }],
          views: { month: "2026-11" },
          obligationTotal: null,
        };
      },
    );
    const list = vi.fn(async () => [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: "bb",
        version: 3,
        archived: false,
      },
      {
        id: "synthetic-archived-account",
        nickname: "Conta arquivada",
        institutionId: "itau",
        archived: true,
      },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      cards: { collection },
      accounts: { list },
    });

    expect((await GET(request())).status).toBe(401);
    expect(collection).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      overview: [{ card: { id: "synthetic-card" }, pending: [] }],
      views: { month: "2026-11" },
      obligationTotal: null,
      accounts: [{ id: "synthetic-account", nickname: "Conta sintética" }],
    });
    expect(collection).toHaveBeenCalledWith("synthetic-session=abc", {
      month: "2026-11",
    });
    expect(list).toHaveBeenCalledWith("synthetic-session=abc");
  });
});

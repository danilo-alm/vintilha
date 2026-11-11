import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET as home } from "@/app/api/investments/home/route";
import { GET as netWorth } from "@/app/api/investments/net-worth/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (path: string, cookie?: string) =>
  new Request(`http://vintilha.test${path}`, {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("private investment page responses", () => {
  it("checks the session, returns the authorized home and forbids storage", async () => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const readHome = vi.fn(async (cookie?: string) => ({
      view: { assets: [{ id: cookie, name: "Ativo sintético" }] },
      series: [],
    }));
    const status = vi.fn(async () => ({
      configured: false,
      source: "synthetic",
    }));
    application.mockResolvedValue({
      access: { authorize },
      investments: { home: readHome },
      investmentMarket: { status },
    });
    const missing = await home(request("/api/investments/home"));
    expect(missing.status).toBe(401);
    expect(readHome).not.toHaveBeenCalled();
    const a = await home(request("/api/investments/home", "synthetic-a"));
    const b = await home(request("/api/investments/home", "synthetic-b"));
    expect(a.headers.get("cache-control")).toBe("private, no-store");
    expect((await a.json()).view.assets[0].id).toBe("synthetic-a");
    expect((await b.json()).view.assets[0].id).toBe("synthetic-b");
    expect(readHome).toHaveBeenCalledWith("synthetic-a");
    expect(status).toHaveBeenCalledWith("synthetic-b");
  });

  it("checks the session and returns only the net worth page projection", async () => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const netWorthPage = vi.fn(async (cookie?: string) => ({
      view: { items: [{ id: cookie, name: "Item sintético" }] },
      series: [],
    }));
    application.mockResolvedValue({
      access: { authorize },
      investments: { netWorthPage },
    });
    const missing = await netWorth(request("/api/investments/net-worth/page"));
    expect(missing.status).toBe(401);
    expect(netWorthPage).not.toHaveBeenCalled();
    const result = await netWorth(
      request("/api/investments/net-worth/page", "synthetic-a"),
    );
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect((await result.json()).view.items[0].id).toBe("synthetic-a");
    expect(netWorthPage).toHaveBeenCalledWith("synthetic-a");
  });
});

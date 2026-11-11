import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/planning/summary/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request("http://vintilha.test/api/planning/summary", {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("GET /api/planning/summary", () => {
  it("authorizes each session and returns its minimal private summary without HTTP caching", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { tenantId: cookie === "synthetic-a" ? "tenant-a" : "tenant-b" };
    });
    const summary = vi.fn(async (cookie: string | undefined) => ({
      projection: null,
      goals: { totalReserved: "0.00", count: 0 },
      budgets: { count: 0, alerts: 0, items: [] },
      agenda: [
        {
          type: "occurrence",
          refId: "synthetic-recurrence",
          date: "2026-11-14",
          effectiveDate: "2026-11-16",
          title: cookie === "synthetic-a" ? "Tenant A" : "Tenant B",
          amount: "12.00",
          kind: "expense",
        },
      ],
    }));
    application.mockResolvedValue({
      access: { authorize },
      planning: { summary },
    });

    const missing = await GET(request());
    expect(missing.status).toBe(401);
    expect(missing.headers.get("cache-control")).toBe("private, no-store");
    expect(summary).not.toHaveBeenCalled();

    const a = await GET(request("synthetic-a"));
    const b = await GET(request("synthetic-b"));
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.headers.get("cache-control")).toBe("private, no-store");
    expect(b.headers.get("cache-control")).toBe("private, no-store");
    expect((await a.json()).agenda[0].title).toBe("Tenant A");
    expect((await b.json()).agenda[0].title).toBe("Tenant B");
    expect(summary.mock.calls).toEqual([["synthetic-a"], ["synthetic-b"]]);
    expect(authorize).toHaveBeenCalledWith("synthetic-a", "accounts:read");
    expect(authorize).toHaveBeenCalledWith("synthetic-b", "accounts:read");
  });
});

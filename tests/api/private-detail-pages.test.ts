import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET as reportPage } from "@/app/api/reports/versions/[id]/page/route";
import { GET as sharingPage } from "@/app/api/sharing/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const req = (path: string, cookie?: string) =>
  new Request(`http://vintilha.test${path}`, {
    headers: cookie ? { cookie } : {},
  });
const context = (id = "synthetic-id") => ({ params: Promise.resolve({ id }) });

beforeEach(() => application.mockReset());

describe("private detail page APIs", () => {
  it("authorizes each page and returns tenant-scoped no-store projections", async () => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const version = vi.fn(async (cookie?: string) => ({
      id: `version-${cookie}`,
      version: 1,
      type: "summary" as const,
      from: "2026-11-01",
      to: "2026-11-10",
      number: 1,
      generatedAt: "2026-11-10T12:00:00.000Z",
      origin: "manual" as const,
      document: {
        type: "summary" as const,
        from: "2026-11-01",
        to: "2026-11-10",
        currency: "BRL" as const,
        basis: "cash",
        accountNames: [],
        generatedAt: "2026-11-10T12:00:00.000Z",
        sections: [],
        limitations: [],
      },
    }));
    const closings = vi.fn(async () => []);
    const overview = vi.fn(async (cookie?: string) => ({
      balances: [],
      obligations: [],
      expenses: [
        {
          id: `sharing-${cookie}`,
          description: "Divisão sintética",
          date: "2026-11-10",
          paidBy: "owner",
          method: "equal",
          total: "40.00",
          disbursed: "40.00",
          myShare: "20.00",
          people: ["owner", "Pessoa sintética"],
          shares: { owner: "20.00", "Pessoa sintética": "20.00" },
          open: [{ person: "Pessoa sintética", amount: "20.00" }],
          settlements: [],
          entryId: null,
        },
      ],
    }));
    const list = vi.fn(async () => [
      {
        id: "account-synthetic",
        nickname: "Conta sintética",
        currency: "BRL" as const,
        institutionId: "bb",
        archived: false,
        type: "checking" as const,
      },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      reports: { version, closings },
      sharing: { overview },
      accounts: { list },
    });

    const handlers = [
      (cookie?: string) =>
        reportPage(
          req("/api/reports/versions/synthetic-id/page", cookie),
          context(),
        ),
      (cookie?: string) =>
        sharingPage(
          req("/api/sharing/synthetic-id/page", cookie),
          context(`sharing-${cookie ?? "synthetic-id"}`),
        ),
    ];
    for (const [index, handler] of handlers.entries()) {
      const anonymous = await handler();
      expect(anonymous.status).toBe(401);
      const response = await handler("synthetic-tenant-a");
      expect(
        response.status,
        `handler ${index}: ${await response.clone().text()}`,
      ).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    const report = await (
      await handlers[0]!
    )("synthetic-tenant-b").then((r) => r.json());
    const split = await (
      await handlers[1]!
    )("synthetic-tenant-b").then((r) => r.json());
    expect(report.version.id).toBe("version-synthetic-tenant-b");
    expect(split.expense.id).toBe("sharing-synthetic-tenant-b");
    expect(overview).toHaveBeenCalledWith("synthetic-tenant-b");
  });

  it("limits the displayed report copy while retaining the total row count", async () => {
    const authorize = vi.fn(async () => ({ tenantId: "synthetic-tenant" }));
    const rows = Array.from({ length: 250 }, (_, index) => [
      { kind: "text", value: `Linha sintética ${index}` },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      reports: {
        version: async () => ({
          id: "report-synthetic",
          version: 1,
          type: "summary",
          from: "2026-11-01",
          to: "2026-11-10",
          number: 1,
          generatedAt: "2026-11-10T12:00:00.000Z",
          origin: "manual",
          document: {
            type: "summary",
            from: "2026-11-01",
            to: "2026-11-10",
            currency: "BRL",
            basis: "cash",
            accountNames: [],
            generatedAt: "2026-11-10T12:00:00.000Z",
            sections: [{ key: "synthetic", columns: ["name"], rows }],
            limitations: [],
          },
        }),
      },
    });
    const response = await reportPage(
      req("/api/reports/versions/report-synthetic/page", "synthetic-session"),
      context("report-synthetic"),
    );
    const body = await response.json();
    expect(body.version.document.sections[0].rows).toHaveLength(200);
    expect(body.totalRows.synthetic).toBe(250);
  });
});

import { beforeEach, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET as agenda } from "@/app/api/planning/pages/agenda/route";
import { GET as budgets } from "@/app/api/planning/pages/budgets/route";
import { GET as envelopes } from "@/app/api/planning/pages/envelopes/route";
import { GET as goals } from "@/app/api/planning/pages/goals/route";
import { GET as projection } from "@/app/api/planning/pages/projection/route";
import { ApplicationFailure } from "@/modules/access/application/access";

beforeEach(() => application.mockReset());

const cases = [
  {
    section: "agenda",
    handler: agenda,
    method: "agendaPage",
    query: "?view=calendar&month=2026-11&day=2026-11-10",
    input: { view: "calendar", month: "2026-11", day: "2026-11-10" },
  },
  {
    section: "budgets",
    handler: budgets,
    method: "budgetsPage",
    query: "?month=2026-10",
    input: { month: "2026-10" },
  },
  {
    section: "envelopes",
    handler: envelopes,
    method: "envelopesPage",
    query: "?month=2026-10",
    input: { month: "2026-10" },
  },
  {
    section: "goals",
    handler: goals,
    method: "goalsPage",
    query: "",
    input: undefined,
  },
  {
    section: "projection",
    handler: projection,
    method: "projectionPage",
    query: "?until=2026-12-10&reserve=no",
    input: { until: "2026-12-10", deductReservations: "false" },
  },
] as const;

it.each(cases)(
  "authorizes and sends only the $section page through a private response",
  async ({ section, handler, method, query, input }) => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const read = vi.fn(async (cookie?: string) => ({
      tenant: cookie,
      synthetic: section,
    }));
    application.mockResolvedValue({
      access: { authorize },
      planning: { [method]: read },
    });
    const request = (cookie?: string) =>
      new Request(
        `http://vintilha.test/api/planning/pages/${section}${query}`,
        {
          headers: cookie ? { cookie } : {},
        },
      );
    const missing = await handler(request());
    expect(missing.status).toBe(401);
    expect(read).not.toHaveBeenCalled();
    const a = await handler(request("synthetic-a"));
    const b = await handler(request("synthetic-b"));
    expect(a.headers.get("cache-control")).toBe("private, no-store");
    expect((await a.json()).tenant).toBe("synthetic-a");
    expect((await b.json()).tenant).toBe("synthetic-b");
    expect(read.mock.calls[0]).toEqual(
      input === undefined ? ["synthetic-a"] : ["synthetic-a", input],
    );
    expect(authorize).toHaveBeenCalledWith("synthetic-a", "accounts:read");
  },
);

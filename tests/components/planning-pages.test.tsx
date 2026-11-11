import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AgendaPageClient } from "@/modules/planning/components/agenda-page-client";
import { BudgetsPageClient } from "@/modules/planning/components/budgets-page-client";
import { EnvelopesPageClient } from "@/modules/planning/components/envelopes-page-client";
import { GoalsPageClient } from "@/modules/planning/components/goals-page-client";
import { ProjectionPageClient } from "@/modules/planning/components/projection-page-client";
import { jsonResponse, navigation, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
const makeClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
};
const skeleton = (
  <div role="status" data-page-skeleton>
    Loading
  </div>
);
const empty = {
  agenda: {
    today: "2026-11-10",
    agenda: { from: "2026-11-10", to: "2027-01-09", items: [] },
    recurrences: [],
    suggestions: [],
    insights: { signals: [], similar: [] },
    accounts: [],
    categories: [],
  },
  budgets: { month: "2026-11", categories: [], items: [], archived: [] },
  envelopes: {
    month: "2026-11",
    categories: [],
    toAssign: "0.00",
    items: [],
    archived: [],
  },
  goals: {
    view: {
      today: "2026-11-10",
      items: [],
      archived: [],
      allocations: [],
      totalReserved: "0.00",
    },
    accounts: [],
    categories: [],
  },
  projection: {
    view: {
      today: "2026-11-10",
      automaticUntil: true,
      nextIncome: null,
      deductReservations: true,
      projection: {
        until: "2026-12-10",
        limitations: [],
        accounts: [],
        consolidated: {
          balance: null,
          incomes: "0.00",
          expenses: "0.00",
          invoices: "0.00",
          pending: "0.00",
          reserved: "0.00",
          projected: null,
          deficit: false,
        },
      },
    },
    scenarios: { active: [] },
    categories: [],
  },
};

const cases = [
  {
    section: "agenda",
    view: <AgendaPageClient input={{}} skeleton={skeleton} />,
    heading: "Agenda and recurrences",
  },
  {
    section: "budgets",
    view: <BudgetsPageClient input={{}} skeleton={skeleton} />,
    heading: "Budgets",
  },
  {
    section: "envelopes",
    view: <EnvelopesPageClient input={{}} skeleton={skeleton} />,
    heading: "Budgets",
  },
  {
    section: "goals",
    view: <GoalsPageClient skeleton={skeleton} />,
    heading: "Goals and reserve",
  },
  {
    section: "projection",
    view: <ProjectionPageClient input={{}} skeleton={skeleton} />,
    heading: "Projection and scenarios",
  },
] as const;

it.each(cases)(
  "loads the $section screen from one private query with its skeleton",
  async ({ section, view, heading }) => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(`/api/planning/pages/${section}`);
      return jsonResponse(empty[section]);
    });
    vi.stubGlobal("fetch", fetch);
    renderUi(view, { queryClient: makeClient(), locale: "en" });
    expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: heading, level: 1 }),
      ).toBeVisible(),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      `/api/planning/pages/${section}`,
    );
  },
);

it("navigates projection filters in the client and keeps the earlier query", async () => {
  const requested: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      requested.push(String(input));
      return jsonResponse(empty.projection);
    }),
  );
  const client = makeClient();
  const view = renderUi(
    <ProjectionPageClient input={{}} skeleton={skeleton} />,
    { queryClient: client, locale: "en" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", {
        name: "Projection and scenarios",
        level: 1,
      }),
    ).toBeVisible(),
  );
  const form = screen.getByRole("button", { name: "Apply" }).closest("form")!;
  fireEvent.submit(form);
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app/planning/projection?until=2026-12-10",
  );
  view.unmount();
  renderUi(<ProjectionPageClient input={{}} skeleton={skeleton} />, {
    queryClient: client,
    locale: "en",
  });
  expect(requested).toEqual(["/api/planning/pages/projection"]);
});

it("shows an error with retry instead of a stale planning page", async () => {
  let fail = true;
  const fetch = vi.fn(async () =>
    fail
      ? jsonResponse({ error: "unavailable" }, 503)
      : jsonResponse(empty.budgets),
  );
  vi.stubGlobal("fetch", fetch);
  renderUi(<BudgetsPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Planning data could not be loaded",
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Budgets", level: 1 }),
    ).toBeVisible(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});

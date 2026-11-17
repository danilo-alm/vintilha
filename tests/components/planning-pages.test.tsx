import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AgendaPageClient } from "@/modules/planning/components/agenda-page-client";
import { BudgetsPageClient } from "@/modules/planning/components/budgets-page-client";
import { EnvelopesPageClient } from "@/modules/planning/components/envelopes-page-client";
import { GoalsPageClient } from "@/modules/planning/components/goals-page-client";
import { ProjectionPageClient } from "@/modules/planning/components/projection-page-client";
import { EntityStore } from "@/lib/entity-store";
import { navigation, renderUi, serveEntities } from "./render";

const clients: QueryClient[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  clients.splice(0).forEach((client) => client.clear());
});
const budget = {
  id: "0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c0c",
  version: 1,
  name: "Limite sintético",
  categoryId: null,
  limit: "500.00",
  startMonth: "2026-11",
  carryOver: "reset",
  cardBase: "commitments",
  alertPercent: 80,
  archived: false,
};
const onlySnapshots = (fetch: ReturnType<typeof serveEntities>) =>
  fetch.mock.calls.every(([input]) =>
    String(input).startsWith("/api/sync/snapshot"),
  );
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
  "computes the $section screen from the synced entities with its skeleton",
  async ({ view, heading }) => {
    const fetch = serveEntities({});
    renderUi(view, {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "en",
    });
    expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: heading, level: 1 }),
      ).toBeVisible(),
    );
    expect(onlySnapshots(fetch)).toBe(true);
  },
);

it("navigates projection filters in the client and computes them without new reads", async () => {
  const fetch = serveEntities({});
  const client = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(
    <ProjectionPageClient input={{}} skeleton={skeleton} />,
    { queryClient: client, entityStore, locale: "en" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", {
        name: "Projection and scenarios",
        level: 1,
      }),
    ).toBeVisible(),
  );
  const reads = fetch.mock.calls.length;
  const form = screen.getByRole("button", { name: "Apply" }).closest("form")!;
  fireEvent.submit(form);
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app/planning/projection?until=2026-12-10",
  );
  view.unmount();
  renderUi(
    <ProjectionPageClient
      input={{ until: "2026-12-10" }}
      skeleton={skeleton}
    />,
    { queryClient: client, entityStore, locale: "en" },
  );
  expect(
    screen.getByRole("heading", { name: "Projection and scenarios", level: 1 }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("shows a budget over its limit and hides its values in privacy mode", async () => {
  const recurrence = {
    id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d",
    version: 1,
    name: "Despesa sintética",
    kind: "expense",
    amount: "1234.56",
    amountType: "fixed",
    unit: "month",
    interval: 1,
    startDate: "2026-11-16",
    endDate: null,
    accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
    categoryId: null,
    active: true,
    exceptions: [],
    links: [],
  };
  const collections = {
    "planning.budgets": [budget],
    "planning.recurrences": [recurrence],
  };
  serveEntities(collections);
  const shown = renderUi(<BudgetsPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(screen.getAllByText("Limite sintético")[0]).toBeVisible(),
  );
  expect(document.body.textContent).toMatch(/734,56/u);
  shown.unmount();

  serveEntities(collections);
  renderUi(<BudgetsPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(screen.getAllByText("Limite sintético")[0]).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/734,56|500,00/u);
});

it("shows an error with retry instead of a stale planning page", async () => {
  let fail = true;
  serveEntities({ "planning.budgets": [budget] }, () => fail);
  renderUi(<BudgetsPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Planning data could not be loaded",
    ),
  );
  expect(screen.queryAllByText("Limite sintético")).toHaveLength(0);
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Budgets", level: 1 }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText("Limite sintético")[0]).toBeVisible();
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import PlanningPage from "@/app/app/planning/page";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { PlanningArea } from "@/modules/planning/components/planning-head";
import { ProjectionPageClient } from "@/modules/planning/components/projection-page-client";
import { syntheticAccount, syntheticReference } from "./entities";
import { navigation, renderUi, serveEntities } from "./render";

const skeleton = (
  <div role="status" data-page-skeleton>
    Loading
  </div>
);
const clients: QueryClient[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  clients.splice(0).forEach((client) => client.clear());
});

const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const goal = {
  id: "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e",
  version: 1,
  kind: "goal",
  name: "Viagem sintética",
  target: "2000.00",
  deadline: null,
  priority: 2,
  accountId,
  categoryId: null,
  emergencyMonths: null,
  essentialCategoryIds: [],
  essentialMonthly: null,
  status: "active",
  contributions: [{ id: "m", date: "2026-11-01", amount: "500.00", note: "" }],
};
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
  accountId,
  categoryId: null,
  active: true,
  exceptions: [],
  links: [],
};
const unknown: Record<string, unknown[]> = {
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "planning.recurrences": [recurrence],
  "planning.goals": [goal],
};
const known = {
  ...unknown,
  "balances.references": [syntheticReference(accountId, "5000.00")],
};

async function open(
  collections: Record<string, unknown[]>,
  options: { hidden?: boolean; locale?: "en" | "pt-BR"; until?: string } = {},
) {
  serveEntities(collections);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  const { until, ...display } = options;
  renderUi(<ProjectionPageClient input={{ until }} skeleton={skeleton} />, {
    queryClient: client,
    entityStore: new EntityStore(),
    ...display,
  });
  await waitFor(() =>
    expect(document.querySelector("[data-page-skeleton]")).toBeNull(),
  );
}
const anchor = () => {
  const blocks = document.querySelectorAll<HTMLElement>("[data-anchor]");
  expect(blocks).toHaveLength(1);
  return within(blocks[0]!);
};

it("starts with the next 60 days, the only night block, and then the figure", async () => {
  await open(known);
  const title = anchor().getByRole("heading", { name: pt.Plans.aheadTitle });
  // The chart counts the bill and says it aloud, one day after the other.
  const chart = anchor().getByRole("slider");
  expect(chart).toHaveAttribute(
    "aria-valuetext",
    expect.stringMatching(/5\.000,00/u),
  );
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  expect(chart).toHaveAttribute(
    "aria-valuetext",
    expect.stringMatching(/3\.765,44/u),
  );
  const figure = screen.getByRole("region", { name: /^Em todas as contas/u });
  expect(figure).toHaveTextContent(/3\.265,44/u);
  expect(
    title.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

it("writes what goals keep once, in the account that closes in the figure", async () => {
  await open(known);
  expect(screen.getAllByText(pt.Plans.savedForGoals)).toHaveLength(1);
  expect(
    screen.getByText(pt.Plans.savedForGoals).closest("div"),
  ).toHaveTextContent(/500,00/u);
  expect(screen.getAllByText(pt.Plans.free)).toHaveLength(1);
});

it("keeps the 60 days when another date is chosen for the figure", async () => {
  await open(known, { until: "2027-11-10" });
  expect(
    anchor().getByRole("heading", { name: pt.Plans.aheadTitle }),
  ).toBeVisible();
  expect(
    screen.getByRole("region", { name: /10 de novembro de 2027/u }),
  ).toBeVisible();
});

it("puts the neutral figure in the night block when no balance is known (D-37)", async () => {
  await open(unknown, { locale: "en" });
  expect(screen.queryByText(en.Plans.aheadTitle)).toBeNull();
  expect(anchor().getAllByText(/R\$\s?0\.00/u).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/unavailable|no data/iu);
});

it("hides every value in privacy mode, also in the chart", async () => {
  await open(known, { hidden: true });
  expect(
    anchor().getByRole("img", { name: pt.Common.chartHidden }),
  ).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(
    /5\.000,00|1\.234,56|3\.765,44|3\.265,44|500,00/u,
  );
});

it("opens the area on the agenda, with four pages in the strip", () => {
  expect(() => PlanningPage()).toThrow("redirect:/app/planning/agenda");
  navigation.pathname = "/app/planning/agenda";
  renderUi(<PlanningArea>conteúdo</PlanningArea>);
  const strip = within(
    screen.getByRole("navigation", { name: pt.Planning.sections }),
  );
  expect(
    strip.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual([
    "/app/planning/agenda",
    "/app/planning/budgets",
    "/app/planning/goals",
    "/app/planning/projection",
  ]);
  expect(strip.getByRole("link", { current: "page" })).toHaveTextContent(
    pt.Planning.nav_agenda,
  );
});

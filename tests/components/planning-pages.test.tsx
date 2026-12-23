import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AgendaPageClient } from "@/modules/planning/components/agenda-page-client";
import { BudgetsPageClient } from "@/modules/planning/components/budgets-page-client";
import { EnvelopesPageClient } from "@/modules/planning/components/envelopes-page-client";
import { GoalsPageClient } from "@/modules/planning/components/goals-page-client";
import { ScenarioBuilder } from "@/modules/planning/components/scenario-builder";
import { ProjectionPageClient } from "@/modules/planning/components/projection-page-client";
import { EntityStore } from "@/lib/entity-store";
import { syntheticAccount, syntheticReference } from "./entities";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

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
    heading: "Calendar",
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
    heading: "Goals",
  },
  {
    section: "projection",
    view: <ProjectionPageClient input={{}} skeleton={skeleton} />,
    heading: "Projection",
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
        name: "Projection",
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
    screen.getByRole("heading", { name: "Projection", level: 1 }),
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

it("groups the limits by whether they were passed, counting each group", async () => {
  const id = (digit: string) => budget.id.replace(/c/gu, digit);
  const label = (digit: string, name: string) => ({
    id: id(digit),
    version: 1,
    type: "category",
    name,
    parentId: null,
    icon: null,
  });
  const limit = (digit: string, name: string, value: string) => ({
    ...budget,
    id: id(digit).replace(/^0/u, "1"),
    name,
    categoryId: id(digit),
    limit: value,
  });
  const expected = (digit: string, amount: string) => ({
    id: id(digit).replace(/^0/u, "2"),
    version: 1,
    name: `Prevista ${digit}`,
    kind: "expense",
    amount,
    amountType: "fixed",
    unit: "month",
    interval: 1,
    startDate: "2026-11-16",
    endDate: null,
    accountId: budget.id,
    categoryId: id(digit),
    active: true,
    exceptions: [],
    links: [],
  });
  serveEntities({
    "ledger.labels": [
      label("a", "Lazer"),
      label("b", "Mercado"),
      label("e", "Casa"),
    ],
    "planning.budgets": [
      limit("a", "Lazer", "100.00"),
      limit("b", "Mercado", "100.00"),
      limit("e", "Casa", "100.00"),
    ],
    "planning.recurrences": [expected("a", "150.00"), expected("b", "90.00")],
  });
  renderUi(<BudgetsPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  const over = await screen.findByRole("region", { name: "Acima do limite 1" });
  const inside = screen.getByRole("region", { name: "Dentro do limite 2" });
  const names = (group: HTMLElement) =>
    within(group)
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent);
  expect(names(over)).toEqual(["Lazer"]);
  expect(names(inside)).toEqual(["Mercado", "Casa"]);
  // The heading already says it; only what is close to the limit keeps a badge.
  expect(within(over).getAllByText("Acima do limite")).toHaveLength(1);
  expect(within(inside).getAllByText("Atenção")).toHaveLength(1);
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

it("says how many months an emergency reserve covers and what is still free in its account", async () => {
  const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
  serveEntities({
    "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
    "balances.references": [syntheticReference(accountId, "5000.00")],
    "planning.goals": [
      {
        id: "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f",
        version: 1,
        kind: "emergency",
        name: "Reserva sintética",
        target: null,
        deadline: null,
        priority: 1,
        accountId,
        categoryId: null,
        emergencyMonths: 6,
        essentialCategoryIds: [],
        essentialMonthly: "2000.00",
        status: "active",
        contributions: [
          { id: "c1", date: "2026-11-01", amount: "3000.00", note: "" },
        ],
      },
    ],
  });
  renderUi(<GoalsPageClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(await screen.findByText("Cobre 1,5 mês")).toBeVisible();
  // The rule behind the figure opens on demand.
  fireEvent.click(screen.getAllByText("Detalhes")[0]!);
  expect(
    screen.getByText(/O alvo são 6 meses da base mensal que você informou/u),
  ).toHaveTextContent(/2\.000,00/u);
  expect(
    screen.getAllByText(/Conta sintética, fora das metas/iu)[0]!.closest("div"),
  ).toHaveTextContent(/2\.000,00/u);
});

it("names what is missing in a simulation and shows months in words", async () => {
  const point = { net: "0.00", balance: "100.00" };
  const spy = stubFetch(
    jsonResponse({
      months: ["2026-12"],
      baseline: [point],
      scenario: [{ net: "-50.00", balance: "-50.00" }],
      comparison: {
        endBalanceDifference: "-150.00",
        totalNetDifference: "-50.00",
        baselineDeficits: [],
        scenarioDeficits: ["2026-12"],
      },
      premises: { startBalanceKnown: true },
    }),
  );
  renderUi(<ScenarioBuilder categories={[]} month="2026-12" />, {
    queryClient: makeClient(),
    locale: "pt-BR",
  });
  const simulate = screen.getByRole("button", { name: "Simular" });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(simulate);
  expect(screen.getByText("Informe um valor diferente de zero.")).toBeVisible();
  expect(spy).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: /^Valor/u }), {
    target: { value: "50,00" },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(simulate);
  expect(
    await screen.findByRole("rowheader", { name: "dez. de 2026" }),
  ).toBeVisible();
  expect(screen.getByText("Saldo negativo em: dez. de 2026")).toBeVisible();
  expect(sentBody(spy).draft.adjustments[0].amount).toBe("50.00");
});

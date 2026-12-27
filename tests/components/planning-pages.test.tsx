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
import {
  syntheticAccount,
  syntheticEntries,
  syntheticReference,
} from "./entities";
import { PlanningArea } from "@/modules/planning/components/planning-head";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

/** The title belongs to the area; a page is there when its own frame leaves. */
const opened = () =>
  waitFor(() =>
    expect(document.querySelector("[data-page-skeleton]")).toBeNull(),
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
    tab: "Calendar",
  },
  {
    section: "budgets",
    view: <BudgetsPageClient input={{}} skeleton={skeleton} />,
    tab: "Limits",
  },
  {
    section: "envelopes",
    view: <EnvelopesPageClient input={{}} skeleton={skeleton} />,
    tab: "Limits",
  },
  {
    section: "goals",
    view: <GoalsPageClient skeleton={skeleton} />,
    tab: "Goals",
  },
  {
    section: "projection",
    view: <ProjectionPageClient input={{}} skeleton={skeleton} />,
    tab: "Projection",
  },
] as const;

it.each(cases)(
  "computes the $section screen from the synced entities with its skeleton",
  async ({ view, section, tab }) => {
    const fetch = serveEntities({});
    navigation.pathname = `/app/planning/${section === "envelopes" ? "budgets/envelopes" : section}`;
    renderUi(<PlanningArea>{view}</PlanningArea>, {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "en",
    });
    expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
    await opened();
    // The limits also name one of the two methods inside their own tab.
    expect(
      screen.getAllByRole("link", {
        current: "page",
        name: new RegExp(`${tab}$`, "u"),
      })[0],
    ).toBeVisible();
    expect(onlySnapshots(fetch)).toBe(true);
  },
);

it("shows how the money without a destination is reached, whatever was received before", async () => {
  const account = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
  serveEntities({
    "accounts.accounts": [syntheticAccount(account, "Conta sintética")],
    "balances.references": [syntheticReference(account, "1000.00")],
    "ledger.entries": syntheticEntries(
      {
        accountId: account,
        amount: "9000.00",
        kind: "income",
        date: "2026-10-05",
      },
      {
        accountId: account,
        amount: "8500.00",
        kind: "expense",
        date: "2026-10-06",
      },
    ),
    "planning.envelopes": [
      {
        id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d",
        version: 1,
        archived: false,
        name: "Envelope sintético",
        categoryIds: [],
        allocations: { "2026-11": "300.00" },
      },
    ],
  });
  renderUi(<EnvelopesPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await opened();
  const sum = screen.getByRole("region", {
    name: "Without a destination today",
  });
  expect(sum).toHaveTextContent("1,200.00");
  expect(
    screen.getByRole("link", { name: "In the accounts today" }).closest("div"),
  ).toHaveTextContent("1,500.00");
  expect(screen.getByText("In envelopes").closest("div")).toHaveTextContent(
    "minus R$300.00",
  );
});

it("asks for a balance when no account has one", async () => {
  serveEntities({});
  renderUi(<EnvelopesPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await opened();
  expect(
    screen.getByRole("link", { name: "Enter an account balance" }),
  ).toHaveAttribute("href", "/app/accounts");
});

it("navigates projection filters in the client and computes them without new reads", async () => {
  const fetch = serveEntities({});
  const client = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(
    <PlanningArea>
      <ProjectionPageClient input={{}} skeleton={skeleton} />
    </PlanningArea>,
    { queryClient: client, entityStore, locale: "en" },
  );
  await opened();
  const reads = fetch.mock.calls.length;
  fireEvent.click(
    screen.getByRole("button", { name: /^Project until when: /u }),
  );
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Another date" }));
  fireEvent.submit(
    screen.getByRole("button", { name: "Apply" }).closest("form")!,
  );
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app/planning/projection?until=2026-12-10",
    { scroll: false },
  );
  fireEvent.click(
    screen.getByRole("button", { name: /^What to do with the money/u }),
  );
  fireEvent.click(
    screen.getByRole("menuitemradio", { name: "Without deducting goals" }),
  );
  expect(navigation.router.push).toHaveBeenLastCalledWith(
    "/app/planning/projection?reserve=no",
    { scroll: false },
  );
  view.unmount();
  renderUi(
    <PlanningArea>
      <ProjectionPageClient
        input={{ until: "2026-12-10" }}
        skeleton={skeleton}
      />
    </PlanningArea>,
    { queryClient: client, entityStore, locale: "en" },
  );
  expect(
    screen.getByRole("heading", { name: "Planning", level: 1 }),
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
  const shown = renderUi(
    <PlanningArea>
      <BudgetsPageClient input={{}} skeleton={skeleton} />
    </PlanningArea>,
    {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "pt-BR",
    },
  );
  expect(await screen.findByText("Passou do limite do mês em")).toBeVisible();
  expect(document.body.textContent).toMatch(/734,56/u);
  shown.unmount();

  serveEntities(collections);
  renderUi(
    <PlanningArea>
      <BudgetsPageClient input={{}} skeleton={skeleton} />
    </PlanningArea>,
    {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "pt-BR",
      hidden: true,
    },
  );
  expect(await screen.findByText("Passou do limite do mês em")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/734,56|500,00/u);
});

it("lists the limits from the one that passed on, each with its state", async () => {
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
  renderUi(
    <PlanningArea>
      <BudgetsPageClient input={{}} skeleton={skeleton} />
    </PlanningArea>,
    {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "pt-BR",
    },
  );
  const heading = await screen.findByRole("heading", { name: "Por categoria" });
  const region = heading.closest("section")!;
  const rows = within(region).getAllByRole("listitem");
  expect(
    rows.map(
      (row) => within(row).getAllByText(/^[A-Z][a-z]+$/u)[0]!.textContent,
    ),
  ).toEqual(["Lazer", "Mercado", "Casa"]);
  expect(within(rows[0]!).getAllByText("Acima").length).toBeGreaterThan(0);
  expect(rows[0]).toHaveTextContent(/R\$\s50,00 além/u);
  expect(within(rows[1]!).getAllByText("Perto").length).toBeGreaterThan(0);
  expect(rows[1]).toHaveTextContent(/90,00 previstos/u);
  expect(rows[2]).toHaveTextContent("nada gasto");
});

it("shows an error with retry instead of a stale planning page", async () => {
  let fail = true;
  serveEntities({ "planning.budgets": [budget] }, () => fail);
  renderUi(
    <PlanningArea>
      <BudgetsPageClient input={{}} skeleton={skeleton} />
    </PlanningArea>,
    {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "en",
    },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Planning could not be loaded",
    ),
  );
  expect(screen.queryByText("Still fits this month")).toBeNull();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await opened();
  expect(screen.getByText("Still fits this month")).toBeVisible();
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
  renderUi(
    <PlanningArea>
      <GoalsPageClient skeleton={skeleton} />
    </PlanningArea>,
    {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
      locale: "pt-BR",
    },
  );
  expect(await screen.findByText(/cobre 1,5 mês/u)).toBeVisible();
  // The rule behind the figure opens on demand.
  const name = screen.getByRole("button", { name: "Reserva sintética" });
  expect(name).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(name);
  expect(name).toHaveAttribute("aria-expanded", "true");
  expect(
    screen.getByText(/O alvo são 6 meses da base mensal que você informou/u),
  ).toHaveTextContent(/2\.000,00/u);
  expect(screen.getByText(/^Conta sintética tem mais/u)).toHaveTextContent(
    /2\.000,00 que ainda não separou/u,
  );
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

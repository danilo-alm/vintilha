import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { PlanningHomeClient } from "@/modules/planning/components/planning-home-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { renderUi, serveEntities } from "./render";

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
function makeClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
}

const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const account = {
  id: accountId,
  version: 1,
  nickname: "Conta sintética",
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived: false,
  sortOrder: 0,
};
const planning: Record<string, unknown[]> = {
  "accounts.accounts": [account],
  "planning.budgets": [
    {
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
    },
  ],
  "planning.recurrences": [
    {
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
    },
  ],
};
const withBalance: Record<string, unknown[]> = {
  ...planning,
  "balances.references": [
    {
      id: accountId,
      version: 1,
      date: "2026-01-01",
      amount: "5000.00",
      note: "",
      recordedAt: "2026-01-01T12:00:00.000Z",
      history: [],
    },
  ],
};

it("computes the planning home from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(withBalance);
  const client = makeClient();
  const entityStore = new EntityStore();
  const first = renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: client,
    entityStore,
    locale: "pt-BR",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
  expect(screen.getByText("Limite sintético")).toBeInTheDocument();
  expect(screen.getAllByText(/1\.234,56/u).length).toBeGreaterThan(0);
  // Past the limit: how far past, without a sign, and the same words for screen readers.
  const limit = within(
    screen.getByText("Limite sintético").closest<HTMLElement>("li")!,
  );
  expect(screen.getByText("Limite sintético").closest("li")).toHaveTextContent(
    /R\$\s734,56 além/u,
  );
  expect(limit.getByText(/Uso do orçamento/u)).toHaveTextContent(
    /247% \(R\$\s734,56 acima de R\$\s500,00\)$/u,
  );
  // The balance ahead already counts the bill, and says it aloud.
  expect(screen.getByText(pt.Plans.aheadTitle)).toBeInTheDocument();
  expect(screen.getAllByText(/3\.765,44/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
  first.unmount();

  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: client,
    entityStore,
    locale: "pt-BR",
  });
  expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("shows a neutral zero with the next step when the projection has no balance (D-37)", async () => {
  serveEntities(planning);
  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
  expect(screen.getByText(en.Planning.freeMissing)).toBeInTheDocument();
  expect(screen.getAllByText(/R\$\s?0\.00/u).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/unavailable|no data/iu);
});

it("hides every value in privacy mode", async () => {
  serveEntities(withBalance);
  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/1\.234,56|734,56|3\.765,44/u);
});

it("shows no values when the entities cannot be read, and retries in English", async () => {
  let failing = true;
  serveEntities(withBalance, () => failing);
  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Planning.loadError),
  );
  expect(screen.queryAllByText("Despesa sintética")).toHaveLength(0);
  failing = false;
  fireEvent.click(screen.getByRole("button", { name: en.Planning.retry }));
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
});

it("shows an invoice on the day it is due, and leaves its closing to the agenda", async () => {
  const cardId = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
  serveEntities({
    "accounts.accounts": [account],
    "cards.cards": [
      {
        id: cardId,
        version: 1,
        nickname: "Cartão sintético",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 15,
        dueDay: 25,
        creditLimit: null,
        payAccountId: null,
        currency: "BRL",
        archived: false,
      },
    ],
    "cards.charges": [
      {
        id: "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e",
        version: 1,
        cardId,
        kind: "purchase",
        date: "2026-11-05",
        description: "Compra sintética",
        merchant: "Loja",
        amount: "42.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: "2026-11",
        categoryId: null,
        refundOf: null,
        requestId: null,
        planGroupId: null,
      },
    ],
  });
  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(await screen.findByText("Fatura do cartão")).toBeVisible();
  expect(screen.queryByText(/^Fecha a fatura/u)).toBeNull();
  expect(screen.getAllByText(/42,00/u)).toHaveLength(1);
});

it("shows how far a goal is", async () => {
  serveEntities({
    ...withBalance,
    "planning.goals": [
      {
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
        contributions: [
          { id: "m", date: "2026-11-01", amount: "500.00", note: "" },
        ],
      },
    ],
  });
  renderUi(<PlanningHomeClient skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  const name = await screen.findByText("Viagem sintética");
  expect(name.closest("li")).toHaveTextContent(/25%/u);
});

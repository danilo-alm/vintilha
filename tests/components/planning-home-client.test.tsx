import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { PlanningHomeClient } from "@/modules/planning/components/planning-home-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { renderUi, serveEntities } from "./render";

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
  const first = renderUi(<PlanningHomeClient />, {
    queryClient: client,
    entityStore,
    locale: "pt-BR",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
  expect(
    screen.getByRole("heading", { name: pt.Planning.title }),
  ).toBeInTheDocument();
  expect(screen.getByText("Limite sintético")).toBeInTheDocument();
  expect(screen.getAllByText(/1\.234,56/u).length).toBeGreaterThan(0);
  expect(screen.getByText(/734,56/u)).toBeInTheDocument();
  // The budget counts the expected occurrence; the projection runs to a month ahead.
  expect(screen.getByText(/3\.765,44/u)).toBeInTheDocument();
  const reads = fetch.mock.calls.length;
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
  first.unmount();

  renderUi(<PlanningHomeClient />, {
    queryClient: client,
    entityStore,
    locale: "pt-BR",
  });
  expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("shows a neutral zero with the next step when the projection has no balance (D-37)", async () => {
  serveEntities(planning);
  renderUi(<PlanningHomeClient />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getAllByText("Despesa sintética")[0]).toBeInTheDocument(),
  );
  // The next step lives in the card's help popover (D-42).
  expect(screen.getByText(en.Planning.projectionLimited)).toBeInTheDocument();
  expect(screen.getAllByText(/R\$\s?0\.00/u).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/unavailable|no data/iu);
});

it("hides every value in privacy mode", async () => {
  serveEntities(withBalance);
  renderUi(<PlanningHomeClient />, {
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
  renderUi(<PlanningHomeClient />, {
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

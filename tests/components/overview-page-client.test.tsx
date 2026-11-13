import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { OverviewPageClient } from "@/modules/overview/components/overview-page-client";
import { EntityStore } from "@/lib/entity-store";
import { jsonResponse, navigation, Providers, renderUi } from "./render";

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

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const account = (id: string, nickname: string) => ({
  id,
  version: 1,
  nickname,
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived: false,
  sortOrder: 0,
});
const base: Record<string, unknown[]> = {
  "accounts.accounts": [
    account("0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a", "Conta sintética"),
    account("0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b", "Outra conta sintética"),
  ],
  "balances.references": [
    {
      id: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
      version: 1,
      date: "2026-01-01",
      amount: "1000.00",
      note: "",
      recordedAt: "2026-01-01T12:00:00.000Z",
      history: [],
    },
  ],
};
function serve(collections: Record<string, unknown[]>, failing = () => false) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (failing()) return jsonResponse({ error: "unavailable" }, 503);
    const names = new URL(String(input), "http://vintilha.test").searchParams
      .get("collections")!
      .split(",");
    return jsonResponse({
      cursor: 1,
      collections: Object.fromEntries(
        names.map((name) => [name, collections[name] ?? []]),
      ),
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("computes each month and account filter from the synced entities without new reads", async () => {
  const fetchMock = serve(base);
  const client = makeClient();
  const entityStore = new EntityStore();
  const first = {
    month: "2026-11",
    accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
  };
  const view = renderUi(
    <OverviewPageClient input={first} skeleton={skeleton} />,
    { queryClient: client, entityStore, locale: "pt-BR" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getAllByText(/1\.000,00/u).length).toBeGreaterThan(0),
  );
  const reads = fetchMock.mock.calls.length;
  for (const input of [
    { month: "2026-10", accountIds: ["0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a"] },
    first,
  ]) {
    view.rerender(
      <Providers queryClient={client} entityStore={entityStore} locale="pt-BR">
        <OverviewPageClient input={input} skeleton={skeleton} />
      </Providers>,
    );
    expect(screen.getAllByText(/1\.000,00/u).length).toBeGreaterThan(0);
  }
  expect(fetchMock).toHaveBeenCalledTimes(reads);
});

it("shows no values when the entities cannot be read, and retries in English", async () => {
  let failing = true;
  serve(base, () => failing);
  renderUi(<OverviewPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The overview could not be loaded",
    ),
  );
  expect(screen.queryByText(/1,000\.00/u)).not.toBeInTheDocument();
  failing = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getAllByText(/1,000\.00/u).length).toBeGreaterThan(0),
  );
});

it("lists the open invoice of a card once, as a link to it", async () => {
  serve({
    ...base,
    "cards.cards": [
      {
        id: "synthetic-card",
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
        id: "synthetic-charge",
        version: 1,
        cardId: "synthetic-card",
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
  renderUi(<OverviewPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /Cartão sintético/u }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText("Cartão sintético")).toHaveLength(1);
  expect(screen.getAllByText(/42,00/u).length).toBeGreaterThan(0);
});

it("changes account filters through the client router and computes each one locally", async () => {
  const fetchMock = serve(base);
  const client = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(
    <OverviewPageClient
      input={{
        month: "2026-11",
        accountIds: ["0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a"],
      }}
      skeleton={skeleton}
    />,
    { queryClient: client, entityStore, locale: "en" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("form", { name: "Accounts analyzed" }),
    ).toBeVisible(),
  );
  fireEvent.submit(screen.getByRole("form", { name: "Accounts analyzed" }));
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app?month=2026-11&accountIds=0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
  );
  const reads = fetchMock.mock.calls.length;
  view.rerender(
    <Providers queryClient={client} entityStore={entityStore} locale="en">
      <OverviewPageClient
        input={{
          month: "2026-11",
          accountIds: ["0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b"],
        }}
        skeleton={skeleton}
      />
    </Providers>,
  );
  fireEvent.submit(screen.getByRole("form", { name: "Accounts analyzed" }));
  expect(navigation.router.push).toHaveBeenLastCalledWith(
    "/app?month=2026-11&accountIds=0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b",
  );
  expect(fetchMock).toHaveBeenCalledTimes(reads);
});

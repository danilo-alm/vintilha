import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { CardsPageClient } from "@/modules/cards/components/cards-page-client";
import { EntityStore } from "@/lib/entity-store";
import { jsonResponse, Providers, renderUi, serveEntities } from "./render";

const clients: QueryClient[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-12T15:00:00Z"));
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

const collections: Record<string, unknown[]> = {
  "accounts.accounts": [
    {
      id: "synthetic-account",
      version: 1,
      nickname: "Conta sintética",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
      maskedIdentifier: null,
      archived: false,
      sortOrder: 0,
    },
  ],
  "cards.cards": [
    {
      id: "synthetic-card",
      version: 1,
      nickname: "Cartão sintético",
      institutionId: null,
      last4: "1234",
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "1000.00",
      payAccountId: "synthetic-account",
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
      date: "2026-11-11",
      description: "Compra sintética",
      merchant: "Loja",
      amount: "125.50",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-12",
      categoryId: null,
      refundOf: null,
      requestId: null,
      planGroupId: null,
    },
  ],
  "cards.obligations": [],
  "ledger.entries": [],
};
const snapshot = (input: RequestInfo | URL) => {
  const names = new URL(String(input), "http://vintilha.test").searchParams
    .get("collections")!
    .split(",");
  return jsonResponse({
    cursor: 1,
    collections: Object.fromEntries(
      names.map((name) => [name, collections[name] ?? []]),
    ),
  });
};

it("shows the collection, keeps the month on the way to the archived ones, and shows the archived empty state", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input) => snapshot(input)),
  );
  const client = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(<CardsPageClient month="2026-11" archived={false} />, {
    queryClient: client,
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/125,50/).length).toBeGreaterThan(0);
  fireEvent.click(
    screen.getByRole("button", { name: "Mais opções de cartões" }),
  );
  expect(
    await screen.findByRole("menuitem", { name: "Cartões arquivados" }),
  ).toHaveAttribute("href", "/app/cards?month=2026-11&archived=true");
  view.rerender(
    <Providers queryClient={client} entityStore={entityStore} locale="pt-BR">
      <CardsPageClient month="2026-11" archived={true} />
    </Providers>,
  );
  expect(
    screen.getByRole("heading", { name: "Cartões arquivados", level: 1 }),
  ).toBeVisible();
  expect(
    screen.getByText("Cartões arquivados aparecem aqui"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Cartão sintético/ }),
  ).not.toBeInTheDocument();
});

it("shows no financial values when the cards cannot be read, and retries in English", async () => {
  let failing = true;
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input) => {
      reads += 1;
      return failing
        ? jsonResponse({ error: "unavailable" }, 503)
        : snapshot(input);
    }),
  );
  renderUi(<CardsPageClient month="2026-11" archived={false} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The cards could not be loaded",
    ),
  );
  expect(screen.queryByText(/125\.50/)).not.toBeInTheDocument();
  failing = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getAllByText(/125\.50/).length).toBeGreaterThan(0),
  );
  expect(reads).toBe(2);
});

it("starts with the first card alone, with no month of zeros", async () => {
  serveEntities({});
  renderUi(<CardsPageClient month="2026-11" archived={false} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
  });
  expect(await screen.findByText("Cadastre seu primeiro cartão")).toBeVisible();
  expect(screen.queryByText("Novembro nos cartões")).toBeNull();
  expect(screen.queryByText(/R\$/u)).toBeNull();
});

it.each([
  ["2026-11-20", "Fatura vencida há 3 dias"],
  ["2026-11-12", "Próxima fatura, em 5 dias"],
])("says on %s whether the amount to pay is past due", async (today, text) => {
  vi.setSystemTime(new Date(`${today}T15:00:00Z`));
  serveEntities({
    ...collections,
    "cards.charges": [
      {
        ...(collections["cards.charges"]![0] as object),
        date: "2026-11-01",
        firstCycle: "2026-11",
      },
    ],
  });
  const { container } = renderUi(
    <CardsPageClient month="2026-11" archived={false} />,
    { queryClient: makeClient(), entityStore: new EntityStore() },
  );
  await waitFor(() =>
    expect(container.querySelector("[data-anchor]")).toHaveTextContent(text),
  );
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { OverviewPageClient } from "@/modules/overview/components/overview-page-client";
import { EntityStore } from "@/lib/entity-store";
import { syntheticEntries } from "./entities";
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
  fireEvent.click(
    screen.getByRole("button", { name: /Resultado de novembro/u }),
  );
  expect(
    await screen.findByText(/Despesas em conta soma só o que saiu das contas/u),
  ).toBeInTheDocument();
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
  const filter = () => screen.getByRole("button", { name: /Accounts shown/ });
  await waitFor(() => expect(filter()).toBeVisible());
  fireEvent.click(filter());
  fireEvent.click(await screen.findByRole("menuitem", { name: "Clear" }));
  fireEvent.click(filter());
  expect(navigation.router.push).toHaveBeenCalledWith("/app?month=2026-11", {
    scroll: false,
  });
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
  expect(filter()).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(reads);
});

it("shows the category budgets when there is no overall one, never their sum", async () => {
  const budget = (id: string, name: string, limit: string) => ({
    id,
    version: 1,
    name,
    categoryId: `category-${id}`,
    limit,
    startMonth: "2026-11",
    carryOver: "reset",
    cardBase: "commitments",
    alertPercent: 80,
    archived: false,
  });
  serve({
    ...base,
    "planning.budgets": [
      budget("a", "Mercado sintético", "600.00"),
      budget("b", "Lazer sintético", "150.00"),
    ],
  });
  renderUi(<OverviewPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(await screen.findByText("Mercado sintético")).toBeVisible();
  expect(screen.getByText("Lazer sintético")).toBeVisible();
  expect(screen.getByText(/600,00/u)).toBeVisible();
  expect(screen.queryByText(/750,00/u)).toBeNull();
  expect(screen.queryByText(/Defina um orçamento geral/u)).toBeNull();
  // Without cards there is nothing to tell apart from the expenses.
  expect(screen.queryByText(/Despesas soma só/u)).toBeNull();
});

const card = {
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
};
const charge = (firstCycle: string, date: string, amount: string) => ({
  id: `charge-${firstCycle}`,
  version: 1,
  cardId: card.id,
  kind: "purchase",
  date,
  description: "Compra sintética",
  merchant: "Loja",
  amount,
  installments: 1,
  installmentNumber: null,
  firstCycle,
  categoryId: null,
  refundOf: null,
  requestId: null,
  planGroupId: null,
});
const show = (input = {}, options = {}) =>
  renderUi(<OverviewPageClient input={input} skeleton={skeleton} />, {
    queryClient: makeClient(),
    entityStore: new EntityStore(),
    locale: "pt-BR",
    ...options,
  });
/** The panel that a heading names. */
const panel = (title: RegExp) =>
  within(
    screen
      .getByRole("heading", { name: title })
      .closest<HTMLElement>("section, article, [data-panel], .rounded-xl")!,
  );

it("opens with one sum: accounts, investments and debts down to the net worth", async () => {
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  show();
  const position = within(
    await screen.findByRole("region", { name: "Patrimônio" }),
  );
  const terms = position.getAllByRole("term").map((term) => term.textContent);
  expect(terms.at(0)).toBe("Dinheiro em conta");
  expect(terms.at(-1)).toBe("Faturas e dívidas");
  const figure = document.querySelector("[data-anchor-value]")!;
  expect(figure.textContent!.replace(/\s/gu, " ")).toBe("R$ 958,00");
  // The debt is said to be taken away, not only drawn in another color.
  expect(position.getAllByRole("definition").at(-1)!.textContent).toMatch(
    /menos .*42,00/u,
  );
  expect(
    position.getByRole("link", { name: /Dinheiro em conta/u }),
  ).toHaveAttribute("href", "/app/accounts");
});

const twoMonths = {
  ...base,
  "ledger.entries": syntheticEntries(
    ...(
      [
        ["2026-09-05", "300.00"],
        ["2026-10-05", "500.00"],
        ["2026-11-05", "800.00"],
      ] as const
    ).map(([date, amount]) => ({
      accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
      kind: "income" as const,
      date,
      amount,
    })),
  ),
};

it("compares a running month in plain words, without a percentage", async () => {
  serve(twoMonths);
  show();
  await screen.findByRole("heading", { name: "Resultado de novembro" });
  const month = panel(/Resultado de novembro/u);
  expect(month.getByText(/vs\. 1 – 10 de out/u)).toBeVisible();
  expect(
    month.getAllByRole("definition").map((item) => item.textContent),
  ).toContainEqual(
    expect.stringMatching(
      /Aumento de .*300,00 na comparação com os mesmos dias de outubro/u,
    ),
  );
  expect(month.queryByText(/%/u)).toBeNull();
  expect(
    month.getAllByRole("link", { name: /Ver o que entrou em/u }),
  ).toHaveLength(3);
});

it("does not call a closed month unfinished", async () => {
  serve(twoMonths);
  show({ month: "2026-10" });
  await screen.findByRole("heading", { name: "Resultado de outubro" });
  expect(screen.queryByText(/mesmos dias/u)).toBeNull();
  expect(
    panel(/Resultado de outubro/u).getAllByText(/%/u).length,
  ).toBeGreaterThan(0);
  // What is free to spend only exists for the month under way.
  expect(screen.queryByRole("heading", { name: /Livre para/u })).toBeNull();
});

it("tells two invoices of the same card apart and marks the one due today", async () => {
  vi.setSystemTime(new Date("2026-11-25T15:00:00Z"));
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [
      charge("2026-11", "2026-11-05", "42.00"),
      charge("2026-12", "2026-11-20", "31.00"),
    ],
  });
  show();
  const rows = await screen.findAllByRole("link", {
    name: /Cartão sintético/u,
  });
  expect(rows).toHaveLength(2);
  const [due, next] = rows.map(
    (row) => row.closest("li")?.textContent ?? row.textContent,
  );
  expect(due).toMatch(/Vence hoje.*42,00/u);
  expect(next).toMatch(/Vence em 25 de dez.*31,00/u);
  expect(next).not.toMatch(/Vence hoje/u);
});

it("gives an empty account one first step instead of a page of zeros", async () => {
  serve({});
  show();
  expect(
    await screen.findByRole("button", { name: "Nova conta" }),
  ).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByText(/R\$/u)).toBeNull();
});

it("keeps the size of every bar out of the page while values are hidden", async () => {
  serve(twoMonths);
  show({}, { hidden: true });
  await screen.findByRole("region", { name: "Patrimônio" });
  expect(document.querySelectorAll("[data-share-bar]").length).toBeGreaterThan(
    0,
  );
  expect(document.querySelectorAll("[data-part]")).toHaveLength(0);
  expect(document.body.textContent).not.toMatch(/\d+,\d{2}/u);
});

it("shows card purchases beside what left the accounts, on a line of their own", async () => {
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  show();
  await screen.findByRole("heading", { name: "Resultado de novembro" });
  const month = panel(/Resultado de novembro/u);
  expect(month.getByText("Despesas em conta")).toBeVisible();
  expect(
    month.getByRole("link", { name: "Compras no cartão" }),
  ).toHaveAttribute("href", "/app/cards?month=2026-11");
  expect(month.getByText(/42,00/u)).toBeVisible();
});

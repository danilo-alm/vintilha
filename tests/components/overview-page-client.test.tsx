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
  vi.setSystemTime(new Date("2026-11-12T15:00:00Z"));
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
  const next = within(
    (await screen.findByRole("heading", { name: "O que vem agora" })).closest(
      "section",
    )!,
  );
  expect(next.getByRole("link", { name: /Fatura do cartão/u })).toHaveAttribute(
    "href",
    "/app/cards/synthetic-card",
  );
  expect(next.getAllByText(/Cartão sintético/u)).toHaveLength(1);
  expect(next.getByText(/42,00/u)).toBeVisible();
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

it("opens with what is free and an account that closes on the same number", async () => {
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  show();
  await screen.findByText(/^Livre para gastar até/u);
  const text = (node: Element | null) =>
    node!.textContent!.replace(/\s/gu, " ");
  expect(text(document.querySelector("[data-anchor-value]"))).toBe("R$ 958,00");
  const terms = screen.getAllByRole("term").map(text);
  expect(terms[0]).toBe("Nas contas do dia a dia");
  expect(terms[1]).toMatch(/Fatura do cartão, 25 de nov/u);
  // The invoice is said to be taken away, not only drawn in another way.
  expect(text(screen.getAllByRole("definition")[1]!)).toMatch(/menos .*42,00/u);
  expect(
    screen.getByRole("link", { name: "Nas contas do dia a dia" }),
  ).toHaveAttribute("href", "/app/accounts");
  expect(
    screen.getByRole("img", { name: /Saldo das contas do dia a dia no mês/u }),
  ).toBeVisible();
});

it("says the date, the balance and what is paid at each point of the trail", async () => {
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  show();
  const chart = await screen.findByRole("slider", {
    name: /^Percorrer o gráfico: Saldo das contas do dia a dia/u,
  });
  const detail = () =>
    document
      .querySelector("[data-trail-detail]")
      ?.textContent!.replace(/\s/gu, " ");
  expect(detail()).toBeUndefined();
  // The keyboard starts on today and walks to what comes next.
  fireEvent.focus(chart);
  expect(detail()).toMatch(/Hoje, 10 de nov.*Saldo agora.*R\$ 1\.000,00/u);
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  expect(detail()).toMatch(
    /^25 de nov.*Saldo previsto.*R\$ 958,00.*Fatura do cartão.*\u2212R\$ 42,00/u,
  );
  expect(chart.getAttribute("aria-valuetext")!.replace(/\s/gu, " ")).toMatch(
    /25 de nov.*Saldo previsto: R\$ 958,00.*Fatura do cartão \u2212R\$ 42,00/u,
  );
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(detail()).toBeUndefined();
  // The mouse shows the closest day and leaves nothing behind.
  fireEvent.pointerMove(chart, {
    clientX: 0,
    clientY: 0,
    pointerType: "mouse",
  });
  expect(detail()).toMatch(/^1 de nov.*Saldo no fim do dia/u);
  fireEvent.pointerLeave(chart, { pointerType: "mouse" });
  expect(detail()).toBeUndefined();
});

it("has nothing to explore in the trail while values are hidden", async () => {
  serve(base);
  show({}, { hidden: true });
  await screen.findAllByRole("img", {
    name: "Gráfico oculto no modo privado",
  });
  expect(screen.queryByRole("slider")).toBeNull();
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
  await screen.findByRole("heading", { name: "Novembro até hoje" });
  const month = panel(/Novembro até hoje/u);
  const comparison = month.getByRole("link", { name: /a mais que/u });
  expect(comparison).toHaveTextContent(
    /300,00 a mais que de 1 a 10 de outubro/u,
  );
  expect(comparison).toHaveAttribute(
    "href",
    "/app/transactions?from=2026-10-01&to=2026-10-10",
  );
  expect(month.queryByText(/%/u)).toBeNull();
  expect(
    month.getAllByRole("link", { name: /Ver o que entrou em/u }),
  ).toHaveLength(3);
});

it("does not call a closed month unfinished", async () => {
  serve(twoMonths);
  show({ month: "2026-10" });
  await screen.findByRole("heading", { name: "Outubro" });
  expect(screen.queryByText(/até hoje/u)).toBeNull();
  expect(
    panel(/^Outubro$/u).getByRole("link", { name: /a mais que/u }),
  ).toHaveTextContent(/200,00 a mais que em setembro/u);
  // What is free to spend only exists for the month under way: a past one shows how it ended.
  expect(screen.queryByText(/Livre para gastar/u)).toBeNull();
  expect(
    screen.getByText(/Nas contas do dia a dia, em 31 de out/u),
  ).toBeVisible();
  expect(
    document
      .querySelector("[data-anchor-value]")!
      .textContent!.replace(/\s/gu, " "),
  ).toBe("R$ 1.800,00");
});

it("tells two invoices of the same card apart and marks the one due today", async () => {
  vi.setSystemTime(new Date("2026-11-25T15:00:00Z"));
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [
      charge("2026-11", "2026-11-05", "42.00"),
      charge("2026-10", "2026-10-05", "31.00"),
    ],
  });
  show();
  const next = within(
    (await screen.findByRole("heading", { name: "O que vem agora" })).closest(
      "section",
    )!,
  );
  const rows = next.getAllByRole("link", { name: /Fatura do cartão/u });
  expect(rows).toHaveLength(2);
  const [late, due] = rows.map(
    (row) => row.closest("li")?.textContent ?? row.textContent,
  );
  expect(due).toMatch(/Vence hoje.*42,00/u);
  expect(late).toMatch(/Vencida.*31,00/u);
  expect(late).not.toMatch(/Vence hoje/u);
});

it("gives an empty account one first step instead of a page of zeros", async () => {
  serve({});
  show();
  expect(
    await screen.findByRole("button", { name: "Adicionar primeira conta" }),
  ).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByText(/R\$/u)).toBeNull();
});

it("keeps the size of every bar out of the page while values are hidden", async () => {
  serve(twoMonths);
  show({}, { hidden: true });
  await screen.findByRole("heading", { name: "Patrimônio" });
  expect(document.querySelectorAll("[data-share-bar]").length).toBeGreaterThan(
    0,
  );
  expect(document.querySelectorAll("[data-part]")).toHaveLength(0);
  // Neither the trail nor the columns may give the size of a value away.
  for (const chart of screen.getAllByRole("img", {
    name: "Gráfico oculto no modo privado",
  }))
    expect(chart.querySelector(".stroke-trail")).toBeNull();
  expect(document.body.textContent).not.toMatch(/\d+,\d{2}/u);
});

it("shows card purchases beside what left the accounts, on a line of their own", async () => {
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  show();
  await screen.findByRole("heading", { name: "Novembro até hoje" });
  const month = panel(/Novembro até hoje/u);
  expect(month.getByText("Gastou").closest("div")).toHaveTextContent(/42,00/u);
  expect(
    month.getByRole("link", { name: /42,00 no cartão, sai na fatura/u }),
  ).toHaveAttribute("href", "/app/cards?month=2026-11");
  // Nothing left the accounts: the result of the accounts alone stays apart and at zero.
  expect(
    month.getByRole("link", {
      name: "Ver o que entrou em: Resultado de receitas e despesas",
    }),
  ).toHaveTextContent(/0,00/u);
});

/** The page as a phone shows it: the hook asks the browser for the width. */
const onPhone = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("40rem"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
const manyDates = {
  ...twoMonths,
  "cards.cards": [
    { ...card, dueDay: 25 },
    { ...card, id: "second-card", nickname: "Cartão das viagens", dueDay: 26 },
  ],
  "cards.charges": [
    charge("2026-10", "2026-10-05", "31.00"),
    charge("2026-11", "2026-11-05", "42.00"),
    {
      ...charge("2026-10", "2026-10-06", "53.00"),
      id: "charge-second-10",
      cardId: "second-card",
    },
    {
      ...charge("2026-11", "2026-11-06", "64.00"),
      id: "charge-second-11",
      cardId: "second-card",
    },
  ],
};
const said = (node: Element) => node.textContent!.replace(/\s/gu, " ");

it("keeps the account of what is free behind a touch on a phone", async () => {
  onPhone();
  serve(manyDates);
  show();
  const fold = await screen.findByRole("button", {
    name: "Como chega nesse valor",
  });
  expect(fold).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Nas contas do dia a dia" }),
  ).toBeNull();
  fireEvent.click(fold);
  expect(fold).toHaveAttribute("aria-expanded", "true");
  expect(
    screen.getByRole("link", { name: "Nas contas do dia a dia" }),
  ).toBeVisible();
});

it("starts with three dates on a phone, with the card in the name, and opens the rest in place", async () => {
  onPhone();
  vi.setSystemTime(new Date("2026-11-20T15:00:00Z"));
  serve(manyDates);
  show();
  const fold = await screen.findByRole("button", {
    name: "Ver mais 1: O que vem agora",
  });
  const next = panel(/O que vem agora/u);
  const rows = next.getAllByRole("listitem").map(said);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatch(/^25 out.*Cartão sintético.*Vencida.*31,00/u);
  expect(rows[1]).toMatch(/^26 out.*Cartão das viagens.*Vencida.*53,00/u);
  fireEvent.click(fold);
  expect(fold).toBeInTheDocument();
  expect(fold).toHaveAccessibleName("Ver menos: O que vem agora");
  expect(next.getAllByRole("listitem")).toHaveLength(4);
  expect(next.getByRole("link", { name: "Ver a agenda" })).toHaveAttribute(
    "href",
    "/app/planning/agenda",
  );
});

it("leads to the agenda on a phone when there is nothing more to open", async () => {
  onPhone();
  serve({
    ...base,
    "cards.cards": [card],
    "cards.charges": [charge("2026-11", "2026-11-05", "42.00")],
  });
  vi.setSystemTime(new Date("2026-11-20T15:00:00Z"));
  show();
  expect(
    await screen.findByRole("link", { name: "Abrir agenda" }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: /Ver mais/u })).toBeNull();
});

it("says the month in three values on a phone and keeps the comparison one touch away", async () => {
  onPhone();
  serve({ ...manyDates });
  show();
  const fold = await screen.findByRole("button", {
    name: "Abrir: Novembro até hoje",
  });
  const month = panel(/Novembro até hoje/u);
  expect(month.getAllByRole("term").map(said)).toEqual([
    "Entrou",
    "Gastou",
    "Sobra do que entrou",
  ]);
  expect(month.queryByRole("link")).toBeNull();
  fireEvent.click(fold);
  expect(fold).toHaveAccessibleName("Fechar: Novembro até hoje");
  expect(month.getByRole("link", { name: /300,00 a mais que/u })).toBeVisible();
  expect(
    month.getByRole("link", { name: /no cartão, sai na fatura/u }),
  ).toBeVisible();
});

it("orders the phone by what is needed first and sums the goals in one card", async () => {
  onPhone();
  serve(manyDates);
  show();
  await screen.findByRole("heading", { name: "Patrimônio" });
  expect(
    screen.getAllByRole("heading", { level: 2 }).map((item) => said(item)),
  ).toEqual([
    "Livre para gastar até 10 de dezembro",
    "O que vem agora",
    "Onde gastou",
    "Limites do mês",
    "Metas",
    "Patrimônio",
    "Novembro até hoje",
    "Mês a mês, nas contas",
  ]);
  const goals = screen.getByRole("link", { name: /^Metas/u });
  expect(goals).toHaveAttribute("href", "/app/planning/goals");
  expect(said(goals)).toMatch(/R\$ 0,00.*Nova meta/u);
});

it("draws no size on a phone while values are hidden", async () => {
  onPhone();
  serve(manyDates);
  show({}, { hidden: true });
  await screen.findByRole("heading", { name: "Patrimônio" });
  expect(document.querySelectorAll("[data-part]")).toHaveLength(0);
  expect(document.querySelector("[data-sparkline] .stroke-trail")).toBeNull();
  expect(document.body.textContent).not.toMatch(/\d+,\d{2}/u);
});

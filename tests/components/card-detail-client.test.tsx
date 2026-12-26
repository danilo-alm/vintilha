import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { CardDetailClient } from "@/modules/cards/components/card-detail-client";
import { ChargeDetailClient } from "@/modules/cards/components/charge-detail-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount, syntheticEntries } from "./entities";
import {
  jsonResponse,
  navigation,
  Providers,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const cardId = "0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c0c";
const chargeId = "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d";
const collections = {
  "accounts.accounts": [
    syntheticAccount("0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a", "Conta sintética"),
  ],
  "cards.cards": [
    {
      id: cardId,
      version: 2,
      nickname: "Cartão sintético",
      institutionId: null,
      last4: "1234",
      product: "Conta família",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "1000.00",
      payAccountId: null,
      currency: "BRL",
      archived: false,
      connectionReference: "synthetic-connection",
    },
  ],
  "cards.charges": [
    {
      id: chargeId,
      version: 1,
      cardId,
      kind: "purchase",
      date: "2026-11-02",
      description: "Compra sintética",
      merchant: "Loja sintética",
      amount: "42.50",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
      requestId: "synthetic-request",
      planGroupId: null,
    },
  ],
};

it("computes the card and its charge details from the same synced entities", async () => {
  const fetch = serveEntities(collections);
  const entityStore = new EntityStore();
  const view = renderUi(<CardDetailClient id={cardId} />, {
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
  expect(
    screen.getByRole("heading", { name: "Fatura de novembro" }),
  ).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("synthetic-connection");
  const reads = fetch.mock.calls.length;

  view.rerender(
    <Providers entityStore={entityStore} locale="pt-BR">
      <ChargeDetailClient id={cardId} chargeId={chargeId} />
    </Providers>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/42,50/u).length).toBeGreaterThan(0);
  // The history at the shop also needs the movements; what the tab already holds is not read again.
  const read = fetch.mock.calls.map(([input]) =>
    new URL(String(input), "https://synthetic.test").searchParams
      .get("collections")!
      .split(","),
  );
  const held = new Set(read.slice(0, reads).flat());
  expect(
    read
      .slice(reads)
      .flat()
      .filter((name) => held.has(name)),
  ).toEqual([]);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("leads with paying the invoice that is due, with the same badge as the overview", async () => {
  vi.setSystemTime(new Date("2026-11-17T15:00:00Z"));
  serveEntities(collections);
  renderUi(<CardDetailClient id={cardId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await screen.findByRole("heading", { name: "Cartão sintético" });
  expect(screen.getByText("Vence hoje")).toBeVisible();
  const primary = screen
    .getAllByRole("button")
    .filter((button) => button.classList.contains("bg-primary"));
  expect(primary.map((button) => button.textContent)).toContain(
    "Registrar pagamento",
  );
});

it("hides the charge amount in privacy mode", async () => {
  serveEntities(collections);
  renderUi(<ChargeDetailClient id={cardId} chargeId={chargeId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética" }),
    ).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/42,50/u);
});

it("warns when the card is not among the synced entities", async () => {
  serveEntities(collections);
  renderUi(<CardDetailClient id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b" />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Cards.notFoundNote),
  );
  expect(screen.queryByText("Cartão sintético")).toBeNull();
});

it("shows a translated error and retries", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<CardDetailClient id={cardId} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Cards.detailFailed),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
});

it("shows what is left to pay on a purchase in installments", async () => {
  const [card] = collections["cards.cards"];
  const [charge] = collections["cards.charges"];
  serveEntities({
    ...collections,
    "cards.cards": [card],
    "cards.charges": [
      { ...charge, amount: "300.00", installments: 3, firstCycle: "2026-10" },
    ],
    "ledger.entries": syntheticEntries({
      accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
      amount: "100.00",
      date: "2026-10-17",
      cardPayment: { cardId, cycle: "2026-10" },
    }),
  });
  renderUi(<ChargeDetailClient id={cardId} chargeId={chargeId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  const left = await screen.findByText(/^2ª de 3 parcelas de/u);
  expect(left).toHaveTextContent(/100,00.*Faltam R\$\s100,00 depois desta/u);
  expect(screen.getByRole("heading", { name: "Em cada fatura" })).toBeVisible();
});

it("draws the statements as links, with the one being read marked", async () => {
  serveEntities({
    ...collections,
    "cards.charges": [{ ...collections["cards.charges"][0]!, installments: 4 }],
  });
  renderUi(<CardDetailClient id={cardId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await screen.findByRole("heading", { name: "Cartão sintético" });
  const columns = screen.getAllByRole("link", { name: /^Fatura de/u });
  expect(columns).toHaveLength(4);
  expect(columns[0]).toHaveAttribute("aria-current");
  expect(columns[1]).toHaveAccessibleName(
    /^Fatura de dezembro, R\$\s10,63, aberta$/iu,
  );
  expect(columns[1]).toHaveAttribute(
    "href",
    `/app/cards/${cardId}?invoice=2026-12`,
  );
});

it("lists the purchases of the chosen category in place of the invoices", async () => {
  const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const [charge] = collections["cards.charges"];
  const data = {
    ...collections,
    "ledger.labels": [
      {
        id: category,
        version: 1,
        name: "Mercado sintético",
        type: "category",
        icon: "food",
        parentId: null,
        archived: false,
      },
    ],
    "cards.charges": [
      charge!,
      {
        ...charge!,
        id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e",
        requestId: "synthetic-request-2",
        description: "Feira sintética",
        categoryId: category,
      },
    ],
  };
  navigation.searchParams = new URLSearchParams({ category });
  serveEntities(data);
  const view = renderUi(<CardDetailClient id={cardId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await screen.findByRole("heading", { name: "1 compra em Mercado sintético" });
  expect(
    screen.getByRole("link", { name: /Feira sintética/u }),
  ).toHaveAttribute(
    "href",
    `/app/cards/${cardId}/charges/0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e`,
  );
  expect(screen.queryByText("Compra sintética")).toBeNull();
  expect(
    screen.getByRole("combobox", { name: "Compras por categoria" }),
  ).toHaveTextContent("Mercado sintético");
  view.unmount();
  navigation.searchParams = new URLSearchParams();
  serveEntities(data);
  renderUi(
    <ChargeDetailClient
      id={cardId}
      chargeId="0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e"
    />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  expect(
    await screen.findByRole("link", { name: "Mercado sintético" }),
  ).toHaveAttribute("href", `/app/cards/${cardId}?category=${category}`);
});

const purchase = collections["cards.charges"][0]!;
const withCharges = (...charges: object[]) => ({
  ...collections,
  "cards.charges": charges,
});
const show = async (view: React.ReactElement, data: object, hidden = false) => {
  const fetch = serveEntities(data as typeof collections);
  renderUi(view, { entityStore: new EntityStore(), locale: "pt-BR", hidden });
  await screen.findByRole("heading", { level: 1 });
  return fetch;
};

const settled = {
  ...collections,
  "cards.cards": [
    { ...collections["cards.cards"][0]!, settledUntil: "2026-10" },
  ],
  "cards.charges": [
    purchase,
    {
      ...purchase,
      id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e",
      date: "2026-10-02",
      firstCycle: "2026-10",
      description: "Compra paga",
    },
  ],
};

it("opens on the current statement, and on another one when the address asks", async () => {
  await show(<CardDetailClient id={cardId} />, settled);
  expect(screen.getByRole("link", { name: "Compra sintética" })).toBeVisible();
  expect(screen.queryByText("Compra paga")).toBeNull();
  cleanup();
  navigation.searchParams = new URLSearchParams({ invoice: "2026-10" });
  await show(<CardDetailClient id={cardId} />, settled);
  expect(
    screen.getByRole("heading", { name: "Fatura de outubro" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Compra paga" })).toHaveAttribute(
    "href",
    `/app/cards/${cardId}/charges/0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e?invoice=2026-10`,
  );
  expect(screen.queryByText("Compra sintética")).toBeNull();
  navigation.searchParams = new URLSearchParams();
});

it("separates installments of older purchases from what was bought in the cycle", async () => {
  await show(
    <CardDetailClient id={cardId} />,
    withCharges(purchase, {
      ...purchase,
      id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e",
      description: "Notebook sintético",
      amount: "300.00",
      installments: 3,
    }),
  );
  const part = (name: string) =>
    within(screen.getByRole("region", { name })).getAllByRole("link");
  expect(part("Compras deste ciclo").map((l) => l.textContent)).toEqual([
    "Compra sintética",
  ]);
  expect(part("Parcelas nesta fatura").map((l) => l.textContent)).toEqual([
    "Notebook sintético",
  ]);
  expect(
    screen.getByRole("radiogroup", { name: "Parte da fatura" }),
  ).toBeInTheDocument();
});

it("records the refund of the purchase on the screen", async () => {
  await show(
    <ChargeDetailClient id={cardId} chargeId={chargeId} />,
    withCharges(purchase),
  );
  // In the header on a computer and under the facts on a phone.
  fireEvent.click(
    screen.getAllByRole("button", { name: "Registrar estorno" })[0]!,
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Registrar estorno",
  });
  expect(within(dialog).queryByRole("radio")).toBeNull();
  expect(within(dialog).queryByText("O estorno já está na fatura?")).toBeNull();
  const spy = stubFetch(jsonResponse({ charge: { id: "r" } }, 201));
  fireEvent.click(within(dialog).getByRole("button", { name: /Salvar/u }));
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(sentBody(spy).details).toMatchObject({
    kind: "refund",
    amount: "42.50",
    description: "Estorno de Compra sintética",
    refundOf: chargeId,
  });
});

it("links the credit the bank already sent instead of recording it twice", async () => {
  const credit = {
    ...purchase,
    id: "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e",
    kind: "refund",
    date: "2026-11-05",
    description: "Crédito sintético",
    version: 3,
  };
  await show(
    <ChargeDetailClient id={cardId} chargeId={chargeId} />,
    withCharges(purchase, credit),
  );
  // In the header on a computer and under the facts on a phone.
  fireEvent.click(
    screen.getAllByRole("button", { name: "Registrar estorno" })[0]!,
  );
  const spy = stubFetch(jsonResponse({ charge: { id: credit.id } }));
  fireEvent.click(
    await screen.findByRole("button", {
      name: /Ligar o crédito Crédito sintético/u,
    }),
  );
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(spy.mock.calls[0]![0]).toBe(
    `/api/cards/${cardId}/charges/${credit.id}`,
  );
  expect(sentBody(spy)).toMatchObject({
    version: 3,
    details: { refundOf: chargeId, amount: "42.50" },
  });
});

it("says a group was automatic and undoes it from the purchase", async () => {
  const groupId = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const part = (id: string, number: number, cycle: string) => ({
    ...purchase,
    id,
    installments: 3,
    installmentNumber: number,
    firstCycle: cycle,
    planGroupId: groupId,
    planLink: "inferred",
  });
  await show(
    <ChargeDetailClient id={cardId} chargeId={chargeId} />,
    withCharges(
      part(chargeId, 1, "2026-11"),
      part("0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e", 2, "2026-12"),
    ),
  );
  expect(screen.getByText("Agrupadas automaticamente")).toBeVisible();
  const spy = stubFetch(jsonResponse({ groupId }));
  fireEvent.click(screen.getByRole("button", { name: "Desfazer associação" }));
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(spy.mock.calls[0]).toMatchObject([
    `/api/cards/${cardId}/installments/${groupId}`,
    { method: "DELETE" },
  ]);
});

const repeated = {
  ...settled,
  "cards.charges": [
    ...settled["cards.charges"].map((charge) => ({
      ...charge,
      description: "Doceria Sintética",
      merchant: "",
      externalId: `line-${charge.date}`,
    })),
    {
      ...purchase,
      id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0f",
      description: "Farmácia sintética",
      merchant: "",
    },
  ],
};

it("searches the statement on the screen and all of them at once", async () => {
  await show(<CardDetailClient id={cardId} />, repeated);
  const field = screen.getByRole("searchbox", {
    name: "Buscar nas faturas deste cartão",
  });
  fireEvent.change(field, { target: { value: "doceria sintetica" } });
  const results = within(
    screen.getByRole("region", { name: "Busca por “doceria sintetica”" }),
  );
  expect(
    results.getByRole("radio", { name: "Nesta fatura (1)" }),
  ).toBeChecked();
  expect(results.getAllByRole("link")).toHaveLength(1);
  fireEvent.click(results.getByRole("radio", { name: "Todas (2)" }));
  expect(results.getAllByRole("link")).toHaveLength(2);
  expect(results.getByText(/85,00/u)).toBeVisible();
  expect(screen.queryByText("Farmácia sintética")).toBeNull();
  expect(new URLSearchParams(window.location.search).get("in")).toBe("all");
  fireEvent.change(field, { target: { value: "nada disso" } });
  expect(
    screen.getByText("Nada com esse nome ou valor neste cartão"),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /limpar/iu }));
  expect(
    screen.getByRole("link", { name: "Farmácia sintética" }),
  ).toBeVisible();
  expect(window.location.search).toBe("");
});

it("shows what was found elsewhere when this statement has nothing", async () => {
  navigation.searchParams = new URLSearchParams({
    invoice: "2026-10",
    q: "farmácia",
  });
  await show(<CardDetailClient id={cardId} />, repeated);
  expect(screen.getByRole("radio", { name: "Todas (1)" })).toBeChecked();
  expect(
    screen.getByRole("link", { name: "Farmácia sintética" }),
  ).toBeVisible();
  navigation.searchParams = new URLSearchParams();
});

it("shows the other purchases at the same place, month by month", async () => {
  const view = <ChargeDetailClient id={cardId} chargeId={chargeId} />;
  await show(view, repeated);
  const history = within(
    screen.getByRole("region", { name: "Com Doceria Sintética" }),
  );
  expect(
    history.getByRole("link", { name: /Doceria Sintética/u }),
  ).toHaveAttribute(
    "href",
    `/app/cards/${cardId}/charges/0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0e`,
  );
  expect(history.getByRole("link", { name: "Ver os 2" })).toBeVisible();
  expect(
    history.getByRole("img", { name: "Doceria Sintética, mês a mês" }),
  ).toBeVisible();
  expect(history.getByText(/85,00/u)).toBeVisible();
  cleanup();
  await show(view, repeated, true);
  expect(document.body).not.toHaveTextContent("42,50");
  cleanup();
  // The only time at a place has no history to show.
  await show(view, collections);
  expect(screen.queryByRole("region", { name: /^Com /u })).toBeNull();
});

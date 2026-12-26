import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EntityStore } from "@/lib/entity-store";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { TransactionsPageClient } from "@/modules/transactions/components/transactions-page-client";
import type { AccountView } from "@/modules/accounts/domain/account";
import { jsonResponse, navigation, Providers, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function makeClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 60_000, gcTime: 60_000 },
    },
  });
  clients.push(client);
  return client;
}

const account: AccountView = {
  id: "account-1",
  nickname: "Conta principal",
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived: false,
  version: 1,
  sortOrder: 0,
};

const accountRecord = {
  id: account.id,
  version: 1,
  nickname: account.nickname,
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived: false,
  sortOrder: 0,
};
const reference = (amount: string, version = 1) => ({
  id: account.id,
  version,
  date: "2026-01-01",
  amount,
  note: "synthetic test balance",
  recordedAt: "2026-01-01T12:00:00.000Z",
  history: [],
});
const snapshot = (collections: string) =>
  jsonResponse({
    cursor: 7,
    collections: Object.fromEntries(
      collections
        .split(",")
        .map((name) => [
          name,
          name === "accounts.accounts"
            ? [accountRecord]
            : name === "balances.references"
              ? [reference("100.00")]
              : [],
        ]),
    ),
  });

it("renders account balances from the synced entities, reads them once and updates after a write", async () => {
  const snapshots: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://vintilha.test");
    if (url.pathname === "/api/sync/snapshot") {
      snapshots.push(url.searchParams.get("collections")!);
      return snapshot(url.searchParams.get("collections")!);
    }
    throw new Error(`Unexpected query ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);

  const entityStore = new EntityStore();
  const queryClient = makeClient();
  const view = renderUi(<AccountsPageClient />, {
    locale: "pt-BR",
    queryClient,
    entityStore,
  });
  await waitFor(() =>
    expect(screen.getAllByText(/100,00/).length).toBeGreaterThan(0),
  );
  expect(screen.getByText("Contas")).toBeInTheDocument();

  view.rerender(
    <Providers
      locale="pt-BR"
      queryClient={queryClient}
      entityStore={entityStore}
    >
      <AccountsPageClient />
    </Providers>,
  );
  // Every collection the page needs was read once; a revisit reads nothing.
  await waitFor(() =>
    expect(snapshots.flatMap((item) => item.split(",")).sort()).toEqual(
      [
        "accounts.accounts",
        "balances.references",
        "ledger.entries",
        "ledger.rates",
        "ledger.reconciliations",
        // An investment account is worth what it holds.
        "investments.assets",
        "investments.declarations",
        "investments.events",
        "investments.incomes",
        "investments.netWorthItems",
        "investments.operations",
        "investments.quotes",
      ].sort(),
    ),
  );

  // A confirmed write answers with its entities; the balance changes without another read.
  act(() =>
    entityStore.applyWrite({
      cursor: 7,
      changes: [
        {
          collection: "balances.references",
          id: account.id,
          version: 2,
          op: "upsert",
          entity: reference("125.00", 2),
        },
      ],
    }),
  );
  await waitFor(() =>
    expect(screen.getAllByText(/125,00/).length).toBeGreaterThan(0),
  );
  expect(screen.queryByText(/100,00/)).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(snapshots.length);
});

it("shows an error instead of values when the synced entities cannot be read", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => jsonResponse({ error: "unavailable" }, 503)),
  );
  renderUi(<AccountsPageClient />, {
    locale: "en",
    queryClient: makeClient(),
    entityStore: new EntityStore(),
  });
  await waitFor(() =>
    expect(screen.getByText(/Try again or sign in/)).toBeInTheDocument(),
  );
  expect(screen.queryByText(/100\.00/)).not.toBeInTheDocument();
});

const record = (id: string, description: string, status: string) => ({
  id,
  version: 1,
  kind: "expense",
  amount: "12.34",
  currency: "BRL",
  accountId: account.id,
  destinationAccountId: null,
  date: "2026-01-05",
  destinationDate: null,
  description,
  payee: "",
  notes: "",
  categoryId: null,
  tagIds: [],
  status,
  splits: null,
  splitAmounts: null,
  ruleId: null,
  origin: {
    type: "manual",
    recordedAt: "2026-01-05T12:00:00.000Z",
    original: {},
  },
  history: [],
});
function ledgerFetch() {
  const snapshots: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://vintilha.test");
    if (url.pathname !== "/api/sync/snapshot")
      throw new Error(`Unexpected query ${url}`);
    const names = url.searchParams.get("collections")!.split(",");
    snapshots.push(...names);
    return jsonResponse({
      cursor: 3,
      collections: Object.fromEntries(
        names.map((name) => [
          name,
          name === "accounts.accounts"
            ? [accountRecord]
            : name === "ledger.entries"
              ? [
                  record("e1", "Mercado sintético", "pending"),
                  record("e2", "Farmácia sintética", "posted"),
                ]
              : [],
        ]),
      ),
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, snapshots };
}

it("filters the synced movements on the client and reads nothing again on rerender", async () => {
  navigation.searchParams = new URLSearchParams("status=pending&q=mercado");
  const { fetchMock } = ledgerFetch();
  const queryClient = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(<TransactionsPageClient />, {
    locale: "en",
    queryClient,
    entityStore,
  });
  await waitFor(() =>
    expect(screen.getByText("Mercado sintético")).toBeInTheDocument(),
  );
  expect(screen.queryByText("Farmácia sintética")).not.toBeInTheDocument();
  const reads = fetchMock.mock.calls.length;
  view.rerender(
    <Providers locale="en" queryClient={queryClient} entityStore={entityStore}>
      <TransactionsPageClient />
    </Providers>,
  );
  expect(screen.getByText("Mercado sintético")).toBeInTheDocument();
  expect(fetchMock.mock.calls.length).toBe(reads);
});

it("shortens the main action on a phone and keeps its full name, with the search sent by the keyboard", async () => {
  navigation.searchParams = new URLSearchParams();
  ledgerFetch();
  renderUi(<TransactionsPageClient />, {
    locale: "en",
    queryClient: makeClient(),
    entityStore: new EntityStore(),
  });
  const action = await screen.findByRole("button", { name: "New transaction" });
  expect(
    action.querySelector("[aria-hidden=true].sm\\:hidden"),
  ).toHaveTextContent(/^New$/u);
  expect(screen.getByPlaceholderText("Search transactions")).toHaveAttribute(
    "enterkeyhint",
    "search",
  );
  expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute(
    "type",
    "submit",
  );
});

it("submits filters through client navigation and answers them without new reads", async () => {
  navigation.searchParams = new URLSearchParams();
  const { fetchMock } = ledgerFetch();
  const queryClient = makeClient();
  const entityStore = new EntityStore();
  const view = renderUi(<TransactionsPageClient />, {
    locale: "en",
    queryClient,
    entityStore,
  });
  await waitFor(() =>
    expect(screen.getByText("Farmácia sintética")).toBeInTheDocument(),
  );
  const reads = fetchMock.mock.calls.length;

  fireEvent.change(screen.getByPlaceholderText("Search transactions"), {
    target: { value: "mercado" },
  });
  fireEvent.submit(
    screen.getByPlaceholderText("Search transactions").closest("form")!,
  );
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app/transactions?q=mercado",
  );

  navigation.searchParams = new URLSearchParams("q=mercado");
  view.rerender(
    <Providers locale="en" queryClient={queryClient} entityStore={entityStore}>
      <TransactionsPageClient />
    </Providers>,
  );
  expect(screen.getByText("Mercado sintético")).toBeInTheDocument();
  expect(screen.queryByText("Farmácia sintética")).not.toBeInTheDocument();

  navigation.searchParams = new URLSearchParams();
  view.rerender(
    <Providers locale="en" queryClient={queryClient} entityStore={entityStore}>
      <TransactionsPageClient />
    </Providers>,
  );
  expect(screen.getByPlaceholderText("Search transactions")).toHaveValue("");
  expect(fetchMock.mock.calls.length).toBe(reads);
});

describe("before the first transaction", () => {
  const show = (accounts: unknown[]) => {
    navigation.searchParams = new URLSearchParams();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        jsonResponse({
          cursor: 1,
          collections: Object.fromEntries(
            new URL(String(input), "http://vintilha.test").searchParams
              .get("collections")!
              .split(",")
              .map((name) => [
                name,
                name === "accounts.accounts" ? accounts : [],
              ]),
          ),
        }),
      ),
    );
    renderUi(<TransactionsPageClient />, {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
    });
  };
  it.each([
    ["Crie uma conta para começar a registrar", [], "Nova conta"],
    ["Registre seu primeiro lançamento", [accountRecord], "Novo lançamento"],
  ])(
    "%s: one matching action, no zeros, search or export",
    async (title, accounts, action) => {
      show(accounts);
      expect(await screen.findByRole("heading", { name: title })).toBeVisible();
      expect(screen.getAllByRole("button", { name: action })).toHaveLength(1);
      expect(screen.queryByText(/R\$/u)).toBeNull();
      expect(screen.queryByRole("searchbox")).toBeNull();
      expect(screen.queryByRole("button", { name: /Exportar/u })).toBeNull();
    },
  );
  it("keeps the search when it is the filters that match nothing", async () => {
    show([accountRecord]);
    await screen.findByRole("heading", { name: /primeiro lançamento/u });
    cleanup();
    navigation.searchParams = new URLSearchParams("q=nada");
    renderUi(<TransactionsPageClient />, {
      queryClient: makeClient(),
      entityStore: new EntityStore(),
    });
    expect(
      await screen.findByText("Nenhum lançamento com estes filtros"),
    ).toBeVisible();
    expect(screen.getByPlaceholderText("Buscar lançamentos")).toBeVisible();
  });
});

it.each([
  ["", "Resultado · todo o período"],
  ["from=2026-10-01&to=2026-10-31", /^Resultado · 1\s?–\s?31 de out\.$/u],
  ["from=2025-10-01", "Resultado · desde 01/10/2025"],
  ["to=2026-10-31", "Resultado · até 31 de out."],
])("says which period the result covers with %s", async (query, name) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
  try {
    navigation.searchParams = new URLSearchParams(query);
    ledgerFetch();
    renderUi(<TransactionsPageClient />, {
      locale: "pt-BR",
      queryClient: makeClient(),
      entityStore: new EntityStore(),
    });
    expect(
      await screen.findByRole("heading", {
        name:
          typeof name === "string"
            ? (text) => text.replace(/\s/gu, " ") === name
            : name,
      }),
    ).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it("applies the category filter from the list itself, keeping the other filters", async () => {
  navigation.searchParams = new URLSearchParams("status=posted");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      jsonResponse({
        cursor: 1,
        collections: Object.fromEntries(
          new URL(String(input), "http://vintilha.test").searchParams
            .get("collections")!
            .split(",")
            .map((name) => [
              name,
              name === "accounts.accounts"
                ? [accountRecord]
                : name === "ledger.entries"
                  ? [record("e1", "Farmácia sintética", "posted")]
                  : [],
            ]),
        ),
      }),
    ),
  );
  renderUi(<TransactionsPageClient />, {
    locale: "pt-BR",
    queryClient: makeClient(),
    entityStore: new EntityStore(),
  });
  const category = await screen.findByRole("combobox", { name: "Categoria" });
  expect(category).toBeVisible();
  expect(category).toHaveTextContent("Categoria");
  // Without tags there is nothing to choose.
  expect(screen.queryByRole("combobox", { name: /tag/iu })).toBeNull();
  await userEvent.click(category);
  await userEvent.click(
    await screen.findByRole("option", { name: "Sem categoria" }),
  );
  expect(navigation.router.push).toHaveBeenCalledWith(
    `/app/transactions?status=posted&categoryId=${uncategorizedCategory}`,
  );
});

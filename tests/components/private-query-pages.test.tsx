import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { EntityStore } from "@/lib/entity-store";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { TransactionsPageClient } from "@/modules/transactions/components/transactions-page-client";
import type { AccountView } from "@/modules/accounts/domain/account";
import type { LedgerQueryResult } from "@/lib/private-query";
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

const ledgerResult = {
  filters: { status: "pending" },
  entries: [],
  evidence: [],
  pending: [],
  unconverted: [],
  charts: { monthly: [], categories: [] },
  totals: {
    income: "0.00",
    expense: "0.00",
    result: "0.00",
    transferIn: "0.00",
    transferOut: "0.00",
    cashMovement: "0.00",
  },
} as unknown as LedgerQueryResult;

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

it("uses cached ledger results for the active filter and keeps them on rerender", async () => {
  navigation.searchParams = new URLSearchParams("status=pending&q=mercado");
  const requested: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    requested.push(url);
    if (url === "/api/accounts") return jsonResponse({ accounts: [account] });
    if (url === "/api/ledger/labels") return jsonResponse({ labels: [] });
    if (url === "/api/ledger/views") return jsonResponse({ views: [] });
    if (url.startsWith("/api/ledger/entries?"))
      return jsonResponse(ledgerResult);
    throw new Error(`Unexpected query ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);

  const queryClient = makeClient();
  const view = renderUi(<TransactionsPageClient />, {
    locale: "en",
    queryClient,
  });
  await waitFor(() =>
    expect(screen.getByText("Transactions")).toBeInTheDocument(),
  );
  expect(requested).toContain("/api/ledger/entries?q=mercado&status=pending");

  view.rerender(
    <Providers locale="en" queryClient={queryClient}>
      <TransactionsPageClient />
    </Providers>,
  );
  await waitFor(() => {
    expect(
      requested.filter((url) => url.startsWith("/api/ledger/entries?")).length,
    ).toBe(1);
  });
});

it("submits filters through client navigation and reuses cached queries on return", async () => {
  navigation.searchParams = new URLSearchParams();
  let ledgerReads = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/accounts") return jsonResponse({ accounts: [account] });
    if (url === "/api/ledger/labels") return jsonResponse({ labels: [] });
    if (url === "/api/ledger/views") return jsonResponse({ views: [] });
    if (url.startsWith("/api/ledger/entries?")) {
      ledgerReads += 1;
      return jsonResponse(ledgerResult);
    }
    throw new Error(`Unexpected query ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);

  const queryClient = makeClient();
  const view = renderUi(<TransactionsPageClient />, {
    locale: "en",
    queryClient,
  });
  await waitFor(() => {
    expect(ledgerReads).toBe(1);
    expect(screen.getByText("Transactions")).toBeInTheDocument();
  });

  fireEvent.change(screen.getByPlaceholderText("Search transactions"), {
    target: { value: "market" },
  });
  fireEvent.submit(
    screen.getByPlaceholderText("Search transactions").closest("form")!,
  );
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app/transactions?q=market",
  );

  navigation.searchParams = new URLSearchParams("q=market");
  view.rerender(
    <Providers locale="en" queryClient={queryClient}>
      <TransactionsPageClient />
    </Providers>,
  );
  await waitFor(() => expect(ledgerReads).toBe(2));

  navigation.searchParams = new URLSearchParams();
  view.rerender(
    <Providers locale="en" queryClient={queryClient}>
      <TransactionsPageClient />
    </Providers>,
  );
  expect(screen.getByPlaceholderText("Search transactions")).toHaveValue("");
  expect(ledgerReads).toBe(2);
});

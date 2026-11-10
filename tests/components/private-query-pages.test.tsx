import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { TransactionsPageClient } from "@/modules/transactions/components/transactions-page-client";
import { invalidatePrivateMutation } from "@/lib/private-query";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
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

function summary(balance: string): BalanceSummary {
  return {
    accountId: account.id,
    status: "calculated",
    reference: {
      date: "2026-01-01",
      amount: "100.00",
      note: "synthetic test balance",
      version: 1,
      recordedAt: "2026-01-01T12:00:00.000Z",
    },
    balance,
    currency: "BRL",
    presentation: balance,
    statement: null,
    movementsCounted: 0,
    movementsBeforeReference: 0,
    pendingCount: 0,
    pendingAmount: "0.00",
    latestMovement: null,
  };
}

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

it("renders account balances from the query cache and updates after invalidation", async () => {
  let currentBalance = "100.00";
  let accountReads = 0;
  let balanceReads = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/accounts") {
      accountReads += 1;
      return jsonResponse({ accounts: [account] });
    }
    if (url === "/api/accounts/balances") {
      balanceReads += 1;
      return jsonResponse([summary(currentBalance)]);
    }
    throw new Error(`Unexpected query ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);

  const queryClient = makeClient();
  const view = renderUi(<AccountsPageClient />, {
    locale: "pt-BR",
    queryClient,
  });
  await waitFor(() =>
    expect(screen.getAllByText(/100,00/).length).toBeGreaterThan(0),
  );
  expect(screen.getByText("Contas")).toBeInTheDocument();

  view.rerender(
    <Providers locale="pt-BR" queryClient={queryClient}>
      <AccountsPageClient />
    </Providers>,
  );
  await waitFor(() => {
    expect(accountReads).toBe(1);
    expect(balanceReads).toBe(1);
  });

  currentBalance = "125.00";
  await invalidatePrivateMutation(queryClient, "/api/ledger/entries", "POST");
  await waitFor(() =>
    expect(screen.getAllByText(/125,00/).length).toBeGreaterThan(0),
  );
  expect(screen.queryByText(/100,00/)).not.toBeInTheDocument();
  expect(balanceReads).toBe(2);
});

it("shows an error instead of cached account values when a refresh fails", async () => {
  let failBalances = false;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/accounts") return jsonResponse({ accounts: [account] });
    if (url === "/api/accounts/balances")
      return failBalances
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse([summary("100.00")]);
    throw new Error(`Unexpected query ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);

  const queryClient = makeClient();
  renderUi(<AccountsPageClient />, { locale: "en", queryClient });
  await waitFor(() =>
    expect(screen.getAllByText(/100\.00/).length).toBeGreaterThan(0),
  );
  failBalances = true;
  await queryClient.invalidateQueries({ queryKey: ["private", "balances"] });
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

import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AccountDetailClient } from "@/modules/accounts/components/account-detail-client";
import type { AccountDetailQueryResult } from "@/modules/accounts/components/account-detail-query";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
const makeClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
};

const page = {
  account: {
    id: "synthetic-account",
    nickname: "Conta sintética",
    institutionId: null,
    type: "checking",
    currency: "BRL",
    favorite: false,
    maskedIdentifier: null,
    archived: false,
    version: 2,
    sortOrder: 1,
  },
  summary: {
    accountId: "synthetic-account",
    status: "calculated",
    reference: null,
    balance: "87.50",
    currency: "BRL",
    presentation: "87.50",
    movementsCounted: 1,
    movementsBeforeReference: 0,
    pendingCount: 0,
    pendingAmount: "0.00",
    latestMovement: "2026-11-10",
  },
  today: "2026-11-11",
  view: "all",
  entryCount: 1,
  result: {
    entries: [
      {
        id: "synthetic-entry",
        kind: "expense",
        amount: "12.50",
        currency: "BRL",
        accountId: "synthetic-account",
        destinationAccountId: null,
        date: "2026-11-10",
        destinationDate: null,
        destinationAmount: null,
        destinationCurrency: null,
        description: "Compra sintética",
        payee: "Loja sintética",
        categoryId: "synthetic-category",
        tagIds: [],
        status: "posted",
        direction: "out",
        splits: null,
        cardPayment: false,
        reconciliationId: false,
      },
    ],
    evidence: [
      {
        entryId: "synthetic-entry",
        accountId: "synthetic-account",
        date: "2026-11-10",
        amount: "12.50",
        kind: "expense",
        currency: "BRL",
        originalAmount: "12.50",
      },
    ],
    pending: [],
    unconverted: [],
    filters: { accountId: "synthetic-account" },
  },
  accounts: [
    {
      id: "synthetic-account",
      nickname: "Conta sintética",
      institutionId: null,
      currency: "BRL",
      archived: false,
    },
  ],
  labels: [
    {
      id: "synthetic-category",
      name: "Alimentação sintética",
      type: "category",
      icon: "food",
      parentId: null,
    },
  ],
  openReconciliationId: null,
} as unknown as AccountDetailQueryResult;

it("shows the account balance, recent movements and a filter-specific private request", async () => {
  const fetch = vi.fn(async () => jsonResponse(page));
  vi.stubGlobal("fetch", fetch);
  renderUi(<AccountDetailClient id="synthetic-account" view="all" />, {
    queryClient: makeClient(),
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText(/87,50/u)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Pendentes" })).toHaveAttribute(
    "href",
    "/app/accounts/synthetic-account?view=pending",
  );
  expect(
    screen.getByRole("link", { name: "Compra sintética" }),
  ).toHaveAttribute(
    "href",
    "/app/transactions/synthetic-entry?accountId=synthetic-account&fromAccountId=synthetic-account&accountView=all",
  );
  expect(fetch).toHaveBeenCalledWith(
    "/api/accounts/synthetic-account/page?view=all",
    { credentials: "same-origin", cache: "no-store" },
  );
});

it("retries a transient account detail failure in English", async () => {
  let fail = true;
  const fetch = vi.fn(async () =>
    fail ? jsonResponse({ error: "unavailable" }, 503) : jsonResponse(page),
  );
  vi.stubGlobal("fetch", fetch);
  renderUi(<AccountDetailClient id="synthetic-account" view="all" />, {
    queryClient: makeClient(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Try again or sign in"),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeInTheDocument(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("archives in place, refreshing the cached detail and discarding sibling account results without reloading the page", async () => {
  let archived = false;
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      archived = true;
      return jsonResponse({
        account: { ...page.account, archived, version: 3 },
      });
    }
    return jsonResponse({
      ...page,
      account: { ...page.account, archived, version: archived ? 3 : 2 },
    });
  });
  vi.stubGlobal("fetch", fetch);
  const client = makeClient();
  client.setQueryData(["private", "accounts"], [{ synthetic: "accounts" }]);
  client.setQueryData(["private", "planning", "summary"], {
    synthetic: "planning",
  });
  renderUi(<AccountDetailClient id="synthetic-account" view="all" />, {
    queryClient: client,
    locale: "pt-BR",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Arquivar conta" }),
  );
  expect(
    await screen.findByRole("button", { name: "Restaurar conta" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith("/api/accounts/synthetic-account", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "archive", version: 2, archived: true }),
  });
  expect(client.getQueryData(["private", "accounts"])).toBeUndefined();
  expect(
    client.getQueryData(["private", "planning", "summary"]),
  ).toBeUndefined();
  expect(reload).not.toHaveBeenCalled();
});

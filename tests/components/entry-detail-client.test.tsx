import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { EntryDetailClient } from "@/modules/transactions/components/entry-detail-client";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
  vi.unstubAllGlobals();
});
const makeClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
};

const backQuery =
  "accountId=00000000-0000-4000-8000-000000000001&fromAccountId=00000000-0000-4000-8000-000000000001&accountView=expense";
const page = {
  entry: {
    id: "synthetic-entry",
    version: 3,
    kind: "expense",
    amount: "12.50",
    currency: "BRL",
    accountId: "00000000-0000-4000-8000-000000000001",
    destinationAccountId: null,
    date: "2026-11-10",
    destinationDate: null,
    destinationAmount: null,
    destinationCurrency: null,
    direction: null,
    description: "Compra sintética do detalhe",
    payee: "Loja sintética",
    notes: "Nota curta sintética",
    categoryId: "synthetic-category",
    tagIds: [],
    status: "posted",
    splits: null,
    cardPayment: null,
    reconciliationId: false,
    ruleId: null,
    mergedFrom: null,
    mergedEnd: null,
    origin: { original: { description: "Compra sintética", payee: "Loja" } },
  },
  accounts: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      nickname: "Conta sintética",
      institutionId: "bb",
      currency: "BRL",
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
  legs: [
    {
      accountId: "00000000-0000-4000-8000-000000000001",
      date: "2026-11-10",
      amount: "-12.50",
      currency: "BRL",
      converted: {
        value: "-12.50",
        rate: "1",
        rateDate: "2026-11-10",
        source: null,
      },
    },
  ],
  files: [],
  match: null,
  other: null,
  backHref: "/app/accounts/00000000-0000-4000-8000-000000000001?view=expense",
};

it("loads a private transaction projection once and reuses it on detail revisit", async () => {
  const fetch = vi.fn(async () => jsonResponse(page));
  vi.stubGlobal("fetch", fetch);
  const queryClient = makeClient();
  const props = { id: "synthetic-entry", backQuery };
  const first = renderUi(<EntryDetailClient {...props} />, {
    queryClient,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética do detalhe" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText(/Loja sintética/u)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Voltar à conta" })).toHaveAttribute(
    "href",
    "/app/accounts/00000000-0000-4000-8000-000000000001?view=expense",
  );
  first.unmount();
  renderUi(<EntryDetailClient {...props} />, {
    queryClient,
    locale: "pt-BR",
  });
  expect(
    screen.getByRole("heading", { name: "Compra sintética do detalhe" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(
    `/api/ledger/entries/synthetic-entry/page?back=${encodeURIComponent(backQuery)}`,
    { credentials: "same-origin", cache: "no-store" },
  );
});

it("retries transient failures in English without retrying a missing movement", async () => {
  let status = 503;
  const fetch = vi.fn(async () =>
    jsonResponse(
      { error: status === 404 ? "not_found" : "unavailable" },
      status,
    ),
  );
  vi.stubGlobal("fetch", fetch);
  renderUi(<EntryDetailClient id="synthetic-entry" backQuery={backQuery} />, {
    queryClient: makeClient(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Transactions could not be loaded",
    ),
  );
  status = 404;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This record does not exist in this space.",
    ),
  );
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

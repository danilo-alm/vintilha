import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { CardDetailClient } from "@/modules/cards/components/card-detail-client";
import { ChargeDetailClient } from "@/modules/cards/components/charge-detail-client";
import type { CardDetailQueryResult } from "@/modules/cards/components/card-detail-query";
import { jsonResponse, Providers, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function makeClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
}

const detail = {
  card: {
    id: "synthetic-card",
    nickname: "Cartão sintético",
    institutionId: null,
    last4: "1234",
    product: "Conta família",
    closingDay: 10,
    dueDay: 17,
    creditLimit: "1000.00",
    payAccountId: null,
    currency: "BRL",
    brand: null,
    version: 2,
    archived: false,
    termsHistory: [],
  },
  invoices: [],
  limit: { limit: "1000.00", used: "42.50", available: "957.50" },
  charges: [
    {
      id: "synthetic-charge",
      cardId: "synthetic-card",
      kind: "purchase",
      date: "2026-11-02",
      description: "Compra sintética",
      merchant: "Loja sintética",
      amount: "42.50",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      refundOf: null,
      planGroupId: null,
      categoryId: null,
      version: 1,
      requestId: "synthetic-request",
    },
  ],
  obligations: [],
  installmentCandidates: [],
  today: "2026-11-11",
  accounts: [{ id: "synthetic-account", nickname: "Conta sintética" }],
  categories: [{ id: "synthetic-category", name: "Categoria sintética" }],
} as unknown as CardDetailQueryResult;

it("shares the same in-memory card snapshot between card and charge details", async () => {
  const fetch = vi.fn(async () => jsonResponse(detail));
  vi.stubGlobal("fetch", fetch);
  const client = makeClient();
  const view = renderUi(<CardDetailClient id="synthetic-card" />, {
    queryClient: client,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByRole("heading", { name: "Faturas" })).toBeInTheDocument();

  view.rerender(
    <Providers queryClient={client} locale="pt-BR">
      <ChargeDetailClient id="synthetic-card" chargeId="synthetic-charge" />
    </Providers>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/42,50/u).length).toBeGreaterThan(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith("/api/cards/synthetic-card/page", {
    credentials: "same-origin",
    cache: "no-store",
  });
});

it("shows a translated error and retries the private detail request", async () => {
  let fail = true;
  const fetch = vi.fn(async () =>
    fail ? jsonResponse({ error: "unavailable" }, 503) : jsonResponse(detail),
  );
  vi.stubGlobal("fetch", fetch);
  renderUi(<CardDetailClient id="synthetic-card" />, {
    queryClient: makeClient(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Cards could not be loaded",
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});

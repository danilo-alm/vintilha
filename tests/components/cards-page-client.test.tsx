import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { CardsPageClient } from "@/modules/cards/components/cards-page-client";
import { privateQueryKeys } from "@/lib/private-query";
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

const collection = {
  overview: [
    {
      card: {
        id: "synthetic-card",
        nickname: "Cartão sintético",
        institutionId: null,
        last4: "1234",
        product: null,
        closingDay: 10,
        dueDay: 17,
        brand: null,
        archived: false,
      },
      open: { closing: "2026-11-10", total: "125.50" },
      pending: [{ outstanding: "80.25" }],
      limit: { limit: "1000.00", used: "80.25", available: "919.75" },
      nextDue: "2026-11-17",
    },
  ],
  accounts: [{ id: "synthetic-account", nickname: "Conta sintética" }],
  views: {
    month: "2026-11",
    consumption: { total: "125.50", count: 1, incomplete: false },
    commitments: { total: "80.25", count: 1 },
    cash: { total: "0.00", count: 0 },
    separateBases: true,
  },
  obligationTotal: null,
};

it("shows the collection, keeps month in status filters, and shows the archived empty state", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => jsonResponse(collection)),
  );
  const client = makeClient();
  const view = renderUi(<CardsPageClient month="2026-11" archived={false} />, {
    queryClient: client,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /Cartão sintético/ }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/125,50/).length).toBeGreaterThan(0);
  expect(screen.getByRole("link", { name: "Arquivados" })).toHaveAttribute(
    "href",
    "/app/cards?month=2026-11&archived=true",
  );
  view.rerender(
    <Providers queryClient={client} locale="pt-BR">
      <CardsPageClient month="2026-11" archived={true} />
    </Providers>,
  );
  expect(
    screen.getByText("Cartões arquivados aparecem aqui"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Cartão sintético/ }),
  ).not.toBeInTheDocument();
});

it("hides stale financial values after a failed refresh and retries in English", async () => {
  let failing = false;
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      reads += 1;
      return failing
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse(collection);
    }),
  );
  const client = makeClient();
  renderUi(<CardsPageClient month="2026-11" archived={false} />, {
    queryClient: client,
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getAllByText(/125\.50/).length).toBeGreaterThan(0),
  );
  failing = true;
  await client.invalidateQueries({
    queryKey: privateQueryKeys.cards("2026-11"),
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Cards could not be loaded",
    ),
  );
  expect(screen.queryByText(/125\.50/)).not.toBeInTheDocument();
  failing = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getAllByText(/125\.50/).length).toBeGreaterThan(0),
  );
  expect(reads).toBe(3);
});

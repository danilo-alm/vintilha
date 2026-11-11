import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { OverviewPageClient } from "@/modules/overview/components/overview-page-client";
import { privateQueryKeys } from "@/lib/private-query";
import { jsonResponse, navigation, Providers, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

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
const result = {
  accounts: [
    { id: "synthetic-account", nickname: "Conta sintética", currency: "BRL" },
  ],
  labels: [],
  data: {
    month: "2026-11",
    today: "2026-11-10",
    period: { from: "2026-11-01", to: "2026-11-10" },
    reference: { from: "2026-10-01", to: "2026-10-10" },
    inProgress: true,
    totals: { income: "20.00", expense: "10.00", result: "10.00" },
    comparison: { income: null, expense: null, result: null },
    unconverted: 0,
    invoices: { hasCards: false, more: 0, rows: [] },
    agenda: [],
    review: { total: 0, byType: {} },
    budget: null,
    goals: [],
    netWorth: [],
    categories: [],
    merchants: [],
  },
  monthly: [],
  balance: {
    knownCount: 1,
    total: "1000.00",
    missing: 0,
    beforeReference: 0,
  },
};

it("uses a separate private query for each overview month and account filter", async () => {
  const requested: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requested.push(String(input));
      expect(init).toMatchObject({
        credentials: "same-origin",
        cache: "no-store",
      });
      return jsonResponse(result);
    }),
  );
  const client = makeClient();
  const first = { month: "2026-11", accountId: "synthetic-account" };
  const view = renderUi(
    <OverviewPageClient input={first} skeleton={skeleton} />,
    { queryClient: client, locale: "pt-BR" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getAllByText(/1\.000,00/u).length).toBeGreaterThan(0),
  );
  expect(requested).toEqual([
    "/api/overview/page?accountIds=synthetic-account&month=2026-11",
  ]);

  view.rerender(
    <Providers queryClient={client} locale="pt-BR">
      <OverviewPageClient
        input={{ month: "2026-10", accountIds: ["synthetic-account"] }}
        skeleton={skeleton}
      />
    </Providers>,
  );
  await waitFor(() => expect(requested).toHaveLength(2));
  expect(requested[1]).toBe(
    "/api/overview/page?accountIds=synthetic-account&month=2026-10",
  );

  view.rerender(
    <Providers queryClient={client} locale="pt-BR">
      <OverviewPageClient input={first} skeleton={skeleton} />
    </Providers>,
  );
  expect(screen.getAllByText(/1\.000,00/u).length).toBeGreaterThan(0);
  expect(requested).toHaveLength(2);
});

it("hides stale overview values after an error and retries in English", async () => {
  let failing = false;
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      reads += 1;
      return failing
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse(result);
    }),
  );
  const client = makeClient();
  renderUi(<OverviewPageClient input={{}} skeleton={skeleton} />, {
    queryClient: client,
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getAllByText(/1,000\.00/u).length).toBeGreaterThan(0),
  );
  failing = true;
  await client.invalidateQueries({ queryKey: privateQueryKeys.overview("") });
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
  expect(reads).toBe(3);
});

it("renders only invoice summary rows supplied by the overview response", async () => {
  const invoice = {
    cardId: "synthetic-card",
    nickname: "Cartão sintético",
    institutionId: null,
    cycle: "2026-11",
    amount: "42.00",
    due: "2026-11-20",
    status: "open",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      jsonResponse({
        ...result,
        data: {
          ...result.data,
          invoices: { hasCards: true, more: 2, rows: [invoice] },
        },
      }),
    ),
  );
  renderUi(<OverviewPageClient input={{}} skeleton={skeleton} />, {
    queryClient: makeClient(),
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /Cartão sintético/u }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText("Cartão sintético")).toHaveLength(1);
  expect(screen.getByRole("link", { name: "Abrir cartões" })).toHaveTextContent(
    "Mais 2",
  );
});

it("changes account filters through the client router and reuses the earlier filter", async () => {
  const accounts = [
    ...result.accounts,
    {
      id: "synthetic-second",
      nickname: "Outra conta sintética",
      currency: "BRL",
    },
  ];
  const requested: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      requested.push(String(input));
      return jsonResponse({ ...result, accounts });
    }),
  );
  const client = makeClient();
  const view = renderUi(
    <OverviewPageClient
      input={{ month: "2026-11", accountIds: ["synthetic-account"] }}
      skeleton={skeleton}
    />,
    { queryClient: client, locale: "en" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("form", { name: "Accounts analyzed" }),
    ).toBeVisible(),
  );
  fireEvent.submit(screen.getByRole("form", { name: "Accounts analyzed" }));
  expect(navigation.router.push).toHaveBeenCalledWith(
    "/app?month=2026-11&accountIds=synthetic-account",
  );

  view.rerender(
    <Providers queryClient={client} locale="en">
      <OverviewPageClient
        input={{ month: "2026-11", accountIds: ["synthetic-second"] }}
        skeleton={skeleton}
      />
    </Providers>,
  );
  await waitFor(() => expect(requested).toHaveLength(2));
  await waitFor(() =>
    expect(
      screen.getByRole("form", { name: "Accounts analyzed" }),
    ).toBeVisible(),
  );
  fireEvent.submit(screen.getByRole("form", { name: "Accounts analyzed" }));
  expect(navigation.router.push).toHaveBeenLastCalledWith(
    "/app?month=2026-11&accountIds=synthetic-second",
  );

  view.rerender(
    <Providers queryClient={client} locale="en">
      <OverviewPageClient
        input={{ month: "2026-11", accountIds: ["synthetic-account"] }}
        skeleton={skeleton}
      />
    </Providers>,
  );
  expect(requested).toHaveLength(2);
});

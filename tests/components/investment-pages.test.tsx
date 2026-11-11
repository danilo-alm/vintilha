import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { InvestmentsHomeClient } from "@/modules/investments/components/investments-home-client";
import { NetWorthPageClient } from "@/modules/investments/components/net-worth-page-client";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
const client = () => {
  const value = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(value);
  return value;
};
const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const home = {
  view: {
    date: "2026-11-10",
    assets: [],
    holdings: [],
    total: null,
    unrealized: null,
    realized: null,
    incomeReceived: "0.00",
    partial: false,
    withoutPriceCount: 0,
    performance: { twr: null, xirr: null, firstFlowDate: null },
    allocation: [],
  },
  series: [],
  marketConfigured: false,
};
const worth = {
  view: {
    date: "2026-11-10",
    result: {
      cash: "0.00",
      investments: "0.00",
      otherAssets: "0.00",
      liabilities: "0.00",
      total: "0.00",
      limitations: [],
      hasOverlaps: false,
    },
    cardDebt: "0.00",
    items: [],
    debts: [],
  },
  series: [],
};

it("loads each investment page once through its private query", async () => {
  const requested: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requested.push(String(input));
      expect(init).toMatchObject({
        cache: "no-store",
        credentials: "same-origin",
      });
      return jsonResponse(String(input).endsWith("/home") ? home : worth);
    }),
  );
  const queryClient = client();
  const homeView = renderUi(<InvestmentsHomeClient skeleton={skeleton} />, {
    queryClient,
    locale: "en",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Investments" })).toBeVisible(),
  );
  homeView.unmount();

  const worthView = renderUi(<NetWorthPageClient skeleton={skeleton} />, {
    queryClient,
    locale: "en",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Net worth and debts" }),
    ).toBeVisible(),
  );
  worthView.unmount();

  renderUi(<InvestmentsHomeClient skeleton={skeleton} />, {
    queryClient,
    locale: "en",
  });
  expect(screen.getByRole("heading", { name: "Investments" })).toBeVisible();
  expect(requested).toEqual([
    "/api/investments/home",
    "/api/investments/net-worth/page",
  ]);
});

it("shows an error instead of old investment values and retries", async () => {
  let fail = false;
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      reads += 1;
      return fail
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse(worth);
    }),
  );
  const queryClient = client();
  renderUi(<NetWorthPageClient skeleton={skeleton} />, {
    queryClient,
    locale: "en",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Net worth and debts" }),
    ).toBeVisible(),
  );
  fail = true;
  await queryClient.invalidateQueries({ queryKey: ["private", "investments"] });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Investments could not be loaded",
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(reads).toBe(3));
});

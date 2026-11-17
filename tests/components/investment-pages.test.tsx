import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { InvestmentsHomeClient } from "@/modules/investments/components/investments-home-client";
import { NetWorthPageClient } from "@/modules/investments/components/net-worth-page-client";
import {
  addOperation,
  createAsset,
} from "@/modules/investments/commands/investments";
import type { InvestmentsState } from "@/modules/investments/domain/state";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { renderUi, serveEntities } from "./render";

const clients: QueryClient[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  clients.splice(0).forEach((client) => client.clear());
});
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

const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
let counter = 0;
const context = {
  now: "2026-11-01T10:00:00.000Z",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
/** One synthetic stock bought for 1,234.56 with its quote recorded, plus a checking account. */
function entities(): Record<string, unknown[]> {
  const state: InvestmentsState = {
    assets: [],
    declarations: [],
    quotes: [],
    incomes: [],
    items: [],
    operations: [],
    events: [],
  };
  const asset = createAsset(
    state,
    {
      details: {
        name: "Ativo sintético",
        ticker: "SINT3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      } as never,
    },
    context,
  );
  addOperation(
    state,
    {
      assetId: asset.id,
      accountId,
      type: "buy",
      date: "2026-11-03",
      quantity: "10",
      unitPrice: "123.456",
      grossTotal: null,
      costs: "0.00",
      note: "",
      recordQuote: true,
    } as never,
    context,
  );
  const plain = JSON.parse(JSON.stringify(state)) as InvestmentsState;
  return {
    "accounts.accounts": [
      {
        id: accountId,
        version: 1,
        nickname: "Conta sintética",
        institutionId: null,
        type: "checking",
        currency: "BRL",
        favorite: false,
        maskedIdentifier: null,
        archived: false,
        sortOrder: 0,
      },
    ],
    "balances.references": [
      {
        id: accountId,
        version: 1,
        date: "2026-01-01",
        amount: "5000.00",
        note: "",
        recordedAt: "2026-01-01T12:00:00.000Z",
        history: [],
      },
    ],
    "investments.assets": plain.assets,
    "investments.declarations": plain.declarations,
    "investments.quotes": plain.quotes,
    "investments.operations": plain.operations,
  };
}

it("computes both investment screens from the synced entities, reading each collection once", async () => {
  const fetch = serveEntities(entities());
  const queryClient = client();
  const entityStore = new EntityStore();
  const home = renderUi(
    <InvestmentsHomeClient marketConfigured={false} skeleton={skeleton} />,
    { queryClient, entityStore, locale: "en" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Investments" })).toBeVisible(),
  );
  expect(screen.getAllByText(/1,234\.56/u).length).toBeGreaterThan(0);
  home.unmount();

  const worth = renderUi(<NetWorthPageClient skeleton={skeleton} />, {
    queryClient,
    entityStore,
    locale: "en",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Net worth and debts" }),
    ).toBeVisible(),
  );
  // 5,000.00 in the account plus 1,234.56 invested.
  expect(screen.getAllByText(/6,234\.56/u).length).toBeGreaterThan(0);
  worth.unmount();

  const reads = fetch.mock.calls.length;
  renderUi(
    <InvestmentsHomeClient marketConfigured={false} skeleton={skeleton} />,
    { queryClient, entityStore, locale: "en" },
  );
  expect(screen.getByRole("heading", { name: "Investments" })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
  const asked = fetch.mock.calls.flatMap(([input]) =>
    (
      new URL(String(input), "http://vintilha.test").searchParams.get(
        "collections",
      ) ?? ""
    ).split(","),
  );
  expect(asked.length).toBe(new Set(asked).size);
});

it("hides investment values in privacy mode", async () => {
  serveEntities(entities());
  renderUi(<NetWorthPageClient skeleton={skeleton} />, {
    queryClient: client(),
    entityStore: new EntityStore(),
    locale: "en",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Net worth and debts" }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/6,234\.56|1,234\.56/u);
});

it("shows a neutral zero for an empty portfolio (D-37)", async () => {
  serveEntities({});
  renderUi(
    <InvestmentsHomeClient marketConfigured={false} skeleton={skeleton} />,
    { queryClient: client(), entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Investments" })).toBeVisible(),
  );
  expect(screen.getAllByText(/R\$\s?0\.00/u).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/unavailable|no data/iu);
});

it("shows an error instead of investment values and retries", async () => {
  let fail = true;
  serveEntities(entities(), () => fail);
  renderUi(<NetWorthPageClient skeleton={skeleton} />, {
    queryClient: client(),
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.InvestmentsExtras.loadError,
    ),
  );
  expect(document.body.textContent).not.toMatch(/6,234\.56/u);
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: en.InvestmentsExtras.retry }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Net worth and debts" }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText(/6,234\.56/u).length).toBeGreaterThan(0);
});

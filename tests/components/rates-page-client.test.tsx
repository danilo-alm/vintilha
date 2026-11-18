import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { RatesPageClient } from "@/modules/currencies/components/rates-page-client";
import { ratesInOrder } from "@/modules/currencies/read-models/rates";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { syntheticAccount } from "./entities";
import { renderUi, serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const rate = (id: string, currency: string, date: string, value: string) => ({
  id,
  version: 1,
  currency,
  date,
  rate: value,
  source: "Fonte sintética",
});
const collections = {
  "accounts.accounts": [
    syntheticAccount("0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a", "Conta em dólar", {
      currency: "USD",
    }),
  ],
  "ledger.rates": [
    rate("r1", "USD", "2026-11-01", "5.10000000"),
    rate("r2", "USD", "2026-11-09", "5.43210000"),
  ],
};

it("orders rates newest first, then by currency", () => {
  expect(
    ratesInOrder([
      rate("a", "USD", "2026-11-01", "1"),
      rate("b", "EUR", "2026-11-09", "1"),
      rate("c", "ARS", "2026-11-09", "1"),
    ] as never).map((item) => item.id),
  ).toEqual(["c", "b", "a"]);
});

it("shows each currency's latest rate from the synced entities", async () => {
  const fetch = serveEntities(collections);
  renderUi(<RatesPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: pt.Exchange.title, level: 1 }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).toMatch(/5,4321/u);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("retries a failed read in English", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<RatesPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Exchange.loadError),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.Exchange.retry }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: en.Exchange.title, level: 1 }),
    ).toBeVisible(),
  );
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { CardDetailClient } from "@/modules/cards/components/card-detail-client";
import { ChargeDetailClient } from "@/modules/cards/components/charge-detail-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount } from "./entities";
import { Providers, renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const cardId = "0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c0c";
const chargeId = "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d";
const collections = {
  "accounts.accounts": [
    syntheticAccount("0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a", "Conta sintética"),
  ],
  "cards.cards": [
    {
      id: cardId,
      version: 2,
      nickname: "Cartão sintético",
      institutionId: null,
      last4: "1234",
      product: "Conta família",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "1000.00",
      payAccountId: null,
      currency: "BRL",
      archived: false,
      connectionReference: "synthetic-connection",
    },
  ],
  "cards.charges": [
    {
      id: chargeId,
      version: 1,
      cardId,
      kind: "purchase",
      date: "2026-11-02",
      description: "Compra sintética",
      merchant: "Loja sintética",
      amount: "42.50",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
      requestId: "synthetic-request",
      planGroupId: null,
    },
  ],
};

it("computes the card and its charge details from the same synced entities", async () => {
  const fetch = serveEntities(collections);
  const entityStore = new EntityStore();
  const view = renderUi(<CardDetailClient id={cardId} />, {
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Cartão sintético" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByRole("heading", { name: "Faturas" })).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("synthetic-connection");
  const reads = fetch.mock.calls.length;

  view.rerender(
    <Providers entityStore={entityStore} locale="pt-BR">
      <ChargeDetailClient id={cardId} chargeId={chargeId} />
    </Providers>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/42,50/u).length).toBeGreaterThan(0);
  expect(fetch).toHaveBeenCalledTimes(reads);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("hides the charge amount in privacy mode", async () => {
  serveEntities(collections);
  renderUi(<ChargeDetailClient id={cardId} chargeId={chargeId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética" }),
    ).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/42,50/u);
});

it("warns when the card is not among the synced entities", async () => {
  serveEntities(collections);
  renderUi(<CardDetailClient id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b" />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Cards.loadError),
  );
  expect(screen.queryByText("Cartão sintético")).toBeNull();
});

it("shows a translated error and retries", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<CardDetailClient id={cardId} />, {
    entityStore: new EntityStore(),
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
});

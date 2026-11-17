import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ImportsPageQuery } from "@/modules/imports/components/imports-page-query";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { renderUi, serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

const cardId = "0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c0c";
const entities = (fileName = "fatura-sintetica.csv") => ({
  "accounts.accounts": [
    {
      id: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
      version: 1,
      nickname: "Conta não citada sintética",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
      maskedIdentifier: null,
      archived: false,
      sortOrder: 0,
    },
  ],
  "cards.cards": [
    {
      id: cardId,
      version: 1,
      nickname: "Cartão sintético",
      institutionId: null,
      last4: null,
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: null,
      payAccountId: null,
      currency: "BRL",
      archived: false,
    },
  ],
  "ledger.imports": [
    {
      id: "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b",
      version: 1,
      target: { type: "card", id: cardId },
      format: "csv",
      fileName,
      recordedAt: "2026-11-10T12:00:00.000Z",
      options: {},
      counts: { imported: 2, duplicate: 0, rejected: 0, skipped: 0 },
      rows: [],
    },
  ],
});

it("lists the batches with their destination from the synced entities, without new reads on revisit", async () => {
  const fetch = serveEntities(entities());
  const entityStore = new EntityStore();
  const first = renderUi(<ImportsPageQuery />, { entityStore, locale: "en" });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /fatura-sintetica\.csv/u }),
    ).toBeVisible(),
  );
  expect(screen.getByText(/^Cartão sintético ·/u)).toBeVisible();
  expect(screen.queryByText("Conta não citada sintética")).toBeNull();
  const reads = fetch.mock.calls.length;
  first.unmount();

  renderUi(<ImportsPageQuery />, { entityStore, locale: "en" });
  expect(
    screen.getByRole("link", { name: /fatura-sintetica\.csv/u }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("shows an error with retry instead of the list", async () => {
  let failing = true;
  serveEntities(entities(), () => failing);
  renderUi(<ImportsPageQuery />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.PersistentAccounts.retryNote,
    ),
  );
  failing = false;
  fireEvent.click(
    screen.getByRole("button", { name: en.PersistentAccounts.retry }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /fatura-sintetica\.csv/u }),
    ).toBeVisible(),
  );
});

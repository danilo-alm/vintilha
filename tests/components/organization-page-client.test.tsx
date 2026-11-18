import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { OrganizationPageClient } from "@/modules/transactions/components/organization-page-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount, syntheticEntries } from "./entities";
import { renderUi, serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const collections = {
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.labels": [
    {
      id: category,
      version: 1,
      name: "Mercado sintético",
      type: "category",
      icon: "food",
      parentId: null,
      archived: false,
    },
  ],
  "ledger.entries": syntheticEntries(
    { accountId, amount: "10.00", categoryId: category },
    { accountId, amount: "20.00", categoryId: category },
  ),
};

it("lists categories from the synced entities with how many records use them", async () => {
  const fetch = serveEntities(collections);
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getByText("Mercado sintético")).toBeVisible(),
  );
  expect(document.body.textContent).toMatch(/2 transactions|2 records/u);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("retries a failed read", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.LedgerFlow.loadError,
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.LedgerFlow.retry }));
  await waitFor(() =>
    expect(screen.getByText("Mercado sintético")).toBeVisible(),
  );
});

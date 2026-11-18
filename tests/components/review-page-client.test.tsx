import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ReviewPageClient } from "@/modules/review/components/review-page-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount, syntheticEntries } from "./entities";
import { renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const accountId = "00000000-0000-4000-8000-000000000001";
const collections = () => ({
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.entries": syntheticEntries(
    {
      accountId,
      amount: "12.50",
      description: "Compra sem categoria sintética",
    },
    {
      accountId,
      amount: "30.00",
      date: "2026-11-05",
      description: "Mercado sem categoria sintético",
    },
  ),
});

it("lists what needs a decision from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const first = renderUi(
    <ReviewPageClient requestedType={null} skeleton={skeleton} />,
    { entityStore, locale: "en" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Uncategorized · 2" }),
    ).toBeVisible(),
  );
  expect(screen.getByText("Compra sem categoria sintética")).toBeVisible();
  expect(screen.getByRole("link", { name: "All · 2" })).toHaveAttribute(
    "href",
    "/app/review",
  );
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore,
    locale: "en",
  });
  expect(
    screen.getByRole("heading", { name: "Uncategorized · 2" }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("shows the filtered empty state for a type with nothing to review", async () => {
  serveEntities(collections());
  renderUi(
    <ReviewPageClient requestedType="transfer-match" skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByText(en.Review.emptyFiltered)).toBeVisible(),
  );
  expect(screen.getByRole("link", { name: en.Review.showAll })).toHaveAttribute(
    "href",
    "/app/review",
  );
});

it("hides amounts in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(screen.getByText("Compra sem categoria sintética")).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/12,50|30,00/u);
});

it("says there is nothing to review in an empty space", async () => {
  serveEntities({});
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByText(en.Review.emptyTitle)).toBeVisible(),
  );
});

it("shows an error instead of the queue and retries", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Review.loadError),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.Review.retry }));
  await waitFor(() =>
    expect(screen.getByText("Compra sem categoria sintética")).toBeVisible(),
  );
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AssetDetailClient } from "@/modules/investments/components/asset-detail-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticPortfolio } from "./entities";
import { renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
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
const market = { configured: false, source: "synthetic-market" };

it("computes the asset screen from the synced entities and reuses them on revisit", async () => {
  const { assetId, collections } = syntheticPortfolio();
  const fetch = serveEntities(collections);
  const entityStore = new EntityStore();
  const first = renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore, locale: "pt-BR" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Ativo sintético" }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText(/1\.234,56/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore, locale: "pt-BR" },
  );
  expect(
    screen.getByRole("heading", { name: "Ativo sintético" }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("hides the position's value in privacy mode", async () => {
  const { assetId, collections } = syntheticPortfolio();
  serveEntities(collections);
  renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "pt-BR", hidden: true },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Ativo sintético" }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/1\.234,56/u);
});

it("shows the error with retry instead of old values", async () => {
  const { assetId, collections } = syntheticPortfolio();
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.InvestmentsExtras.loadError,
    ),
  );
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: en.InvestmentsExtras.retry }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Ativo sintético" }),
    ).toBeVisible(),
  );
});

it("leads with recording an operation and keeps every other action secondary", async () => {
  const { assetId, collections } = syntheticPortfolio();
  serveEntities(collections);
  renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  await screen.findByRole("heading", { name: "Ativo sintético" });
  const primary = screen
    .getAllByRole("button")
    .filter((button) => button.classList.contains("bg-primary"));
  expect(primary.map((button) => button.textContent)).toEqual([
    "Registrar operação",
  ]);
});

it("shows the average price beside the known cost", async () => {
  const { assetId, collections } = syntheticPortfolio();
  serveEntities(collections);
  renderUi(
    <AssetDetailClient id={assetId} market={market} skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  const label = await screen.findByText("Preço médio");
  expect(label.closest("dt")!.parentElement).toHaveTextContent(/123,46/u);
});

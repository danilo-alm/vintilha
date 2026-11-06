import { describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  api,
  applyDisplay,
  e2e,
  signedIn,
  setupBrowser,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

/** Synthetic tickers answered by tests/e2e/support/fake-brapi.ts; each test uses its own. */
async function seedAsset(
  context: BrowserContext,
  ticker: string,
  name = `Ativo sintético ${ticker}`,
) {
  const { post } = api(context);
  const broker = await seedAccount(context, {
    nickname: "Corretora sintética",
    type: "investment",
  });
  const { asset } = await post(
    "/api/investments/assets",
    { name, ticker, assetClass: "stock-on", listed: true, currency: "BRL" },
    201,
  );
  await post("/api/investments/declarations", {
    accountId: broker.id,
    assetId: asset.id,
    effectiveDate: "2026-10-01",
    quantity: "100",
    costTotal: null,
    cause: "initial",
    note: "",
  });
  return asset as { id: string };
}
async function providerCalls() {
  const response = await fetch(`${e2e().brapiOrigin}/__calls`);
  return (await response.json()) as Record<string, number>;
}

describe("market data on the asset page", () => {
  it("shows the delayed price with its source and period, and records it once as the person's quote", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    const asset = await seedAsset(context, "SNTE3", "Empresa Sintética E2E");
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const market = page.getByRole("region", { name: "Market price" });
    await ui(market.getByText("SNTE3", { exact: true })).toBeVisible();
    await ui(market.getByText("Delayed", { exact: true })).toBeVisible();
    await ui(market.getByText("source brapi", { exact: true })).toBeVisible();
    await ui(market.getByText(/^Price as of /u)).toBeVisible();
    await ui(market.getByText(/^Daily closes · /u)).toBeVisible();
    const record = market.getByRole("button", {
      name: "Record as 11/04/2026 quote",
    });
    await record.click();
    await ui(market.getByText("Quote for 11/04/2026 recorded.")).toBeVisible();
    // The person's own quotes now carry the day, the nature and the source.
    await ui(
      page.getByRole("region", { name: "Quotes" }).getByText(/brapi/u),
    ).toBeVisible();
    await page.reload();
    await ui(
      market.getByText(/^You already have a 11\/04\/2026 quote/u),
    ).toBeVisible();
    await ui(market.getByRole("button", { name: /^Record as/u })).toHaveCount(
      0,
    );
    // Two visits, one record and a refetch: the caches spared the provider every repeat.
    const calls = await providerCalls();
    expect(calls["/api/v2/stocks/quote:SNTE3"]).toBe(1);
    expect(calls["/api/v2/stocks/historical:SNTE3"]).toBe(1);
  });

  it("says when the provider has no data, without valuing the asset at a price", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 768,
    });
    const asset = await seedAsset(context, "SNTZ3");
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const market = page.getByRole("region", { name: "Market price" });
    await ui(
      market.getByText("brapi has no data for SNTZ3.", { exact: false }),
    ).toBeVisible();
    await ui(market.getByRole("button", { name: /^Record as/u })).toHaveCount(
      0,
    );
  });

  it("explains a provider failure with a closed reason and keeps the page usable", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    const asset = await seedAsset(context, "SNTX3");
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const market = page.getByRole("region", { name: "Market price" });
    await ui(
      market.getByText(/^Could not check the price: the provider is down/u),
    ).toBeVisible();
    await ui(page.getByRole("button", { name: "Add quote" })).toBeEnabled();
  });

  it("fits a phone in Portuguese without horizontal scrolling", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "dark",
      width: 360,
    });
    const asset = await seedAsset(
      context,
      "SNTE3",
      "Empresa Sintética com um nome bastante longo para telas estreitas",
    );
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const market = page.getByRole("region", { name: "Preço de mercado" });
    await ui(market.getByText("Atrasado", { exact: true })).toBeVisible();
    await ui(
      market.getByRole("button", { name: /^Registrar como cotação/u }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

describe("market quotes from the portfolio", () => {
  it("records every held listed asset and summarizes the outcome", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    await seedAsset(context, "SNTF11", "Fundo Sintético E2E");
    await seedAsset(context, "SNTY3");
    await page.goto(`${e2e().origin}/app/investments`);
    await page
      .getByRole("button", { name: "Record market quotes", exact: true })
      .click();
    await ui(
      page.getByText(/1 recorded · 1 not found at the source/u),
    ).toBeVisible();
    // Repeating keeps the quote already recorded for that day.
    await page
      .getByRole("button", { name: "Record market quotes", exact: true })
      .click();
    await ui(page.getByText(/^1 kept/u)).toBeVisible();
  });
});

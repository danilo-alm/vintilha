import { describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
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
    { name, ticker, assetClass: "stock", listed: true, currency: "BRL" },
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
  it("shows the delayed price and its period without naming the provider, and records it once as the person's quote", async () => {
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
    await ui(page.locator("main")).not.toContainText(/brapi/iu);
    await ui(market.getByText(/^Price as of /u)).toBeVisible();
    await ui(market.getByText(/^Daily closes · /u)).toBeVisible();
    const record = market.getByRole("button", {
      name: "Record as 11/04/2026 quote",
    });
    await record.click();
    await ui(market.getByText("Quote for 11/04/2026 recorded.")).toBeVisible();
    // The person's own quotes now carry the day, the nature and the source, named by its role.
    const quotes = page.getByRole("region", { name: "Quotes" });
    await quotes.getByRole("button", { name: /^Quotes/u }).click();
    const quote = quotes.getByRole("listitem");
    await ui(quote).toContainText("Market (delayed)");
    await quote.getByRole("button").click();
    const edit = page.getByRole("dialog");
    await ui(edit.getByText("Market (delayed)", { exact: true })).toBeVisible();
    await ui(edit.getByRole("textbox", { name: "Source" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await ui(page.locator("main")).not.toContainText(/brapi/iu);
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
      market.getByText("The market source has no price for SNTZ3.", {
        exact: false,
      }),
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
      market.getByText(/^Could not check the price: the price source is down/u),
    ).toBeVisible();
    await ui(page.getByRole("button", { name: "Add quote" })).toBeEnabled();
  });

  it("leads with the market price beside the asset and filters the daily chart by period", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    const asset = await seedAsset(context, "SNTG3", "Série Longa Sintética");
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const market = page.getByRole("region", { name: "Market price" });
    await ui(market.getByText("SNTG3", { exact: true })).toBeVisible();
    // The hero comes right after the page title, before the person's position.
    const order = await page.evaluate(() => {
      const top = (selector: string) =>
        document.querySelector(selector)?.getBoundingClientRect().top ?? -1;
      const region = (name: string) =>
        [...document.querySelectorAll("section")].find(
          (s) => s.querySelector("h2")?.textContent === name,
        );
      return {
        title: top("h1"),
        market: region("Market price")?.getBoundingClientRect().top ?? -1,
        position: region("Market value")?.getBoundingClientRect().top ?? -1,
      };
    });
    expect(order.title).toBeLessThan(order.market);
    expect(order.market).toBeLessThan(order.position);
    const periods = market.getByRole("radiogroup", { name: "Period" });
    await ui(periods.getByRole("radio")).toHaveCount(3);
    await ui(periods.getByRole("radio", { name: /1 day|1D/u })).toHaveCount(0);
    await ui(
      periods.getByRole("radio", { name: "Last 3 months" }),
    ).toBeChecked();
    await ui(
      market.getByText("Daily closes · 08/05/2026 – 11/04/2026"),
    ).toBeVisible();
    await periods.getByText("5D", { exact: true }).click();
    await ui(
      market.getByText("Daily closes · 11/02/2026 – 11/04/2026"),
    ).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await ui(periods.getByRole("radio", { name: "Last month" })).toBeChecked();
    await ui(
      market.getByText("Daily closes · 10/05/2026 – 11/04/2026"),
    ).toBeVisible();
    // Filtering slices the series already loaded: the provider was asked once.
    const calls = await providerCalls();
    expect(calls["/api/v2/stocks/historical:SNTG3"]).toBe(1);
    await ui(page.locator("main")).not.toContainText(/brapi/iu);
  });

  it("keeps identity and a neutral next step for an asset without a public price", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 768,
    });
    const { post } = api(context);
    const { asset } = await post(
      "/api/investments/assets",
      {
        name: "Fundo fechado sintético",
        ticker: "SNTW11",
        assetClass: "fund",
        listed: false,
        currency: "BRL",
      },
      201,
    );
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    await ui(
      page.getByRole("heading", { level: 1, name: "Fundo fechado sintético" }),
    ).toBeVisible();
    const market = page.getByRole("region", { name: "Preço de mercado" });
    await ui(market.getByRole("note")).toContainText(
      "Ativo fora de bolsa não tem preço público",
    );
    await ui(market).not.toContainText(/R\$/u);
    await ui(market.getByRole("radiogroup")).toHaveCount(0);
  });

  it("fits long names and large values on a phone in Portuguese", async () => {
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
    await api(context).post("/api/investments/quotes", {
      assetId: asset.id,
      date: "2026-11-05",
      price: "98765432101.23",
      nature: "manual",
      source: "Nota da corretora sintética",
    });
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
    const position = page.getByRole("region", { name: "Valor de mercado" });
    await ui(
      position.getByText(/9\.876\.543\.210\.123,00/u).first(),
    ).toBeVisible();
    expect(
      await position
        .locator("dd, [data-anchor-value]")
        .evaluateAll((values) =>
          values.every((value) => value.scrollWidth <= value.clientWidth),
        ),
    ).toBe(true);
    await expectAccessible(page, "Investment asset with a market price");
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

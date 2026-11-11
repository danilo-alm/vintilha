import { describe, expect, it } from "vitest";
import type { Page } from "@playwright/test";
import {
  api,
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { seedAccount } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";

setupBrowser();

it("reuses the portfolio and net worth queries while moving between the two pages", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  const reads = { home: 0, worth: 0 };
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const path = new URL(request.url()).pathname;
    if (path === "/api/investments/home") reads.home += 1;
    if (path === "/api/investments/net-worth/page") reads.worth += 1;
  });
  const first = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/investments/home",
  );
  await page.goto(`${origin}/app/investments`);
  expect((await first).status()).toBe(200);
  await ui(
    page.getByRole("heading", { name: "Investments", exact: true }),
  ).toBeVisible();
  const worthLink = page.getByRole("link", {
    name: "Net worth and debts",
    exact: true,
  });
  await worthLink.click();
  await ui(
    page.getByRole("heading", { name: "Net worth and debts", exact: true }),
  ).toBeVisible();
  await expect.poll(() => reads.worth).toBe(1);
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await ui(
    page.getByRole("heading", { name: "Investments", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Net worth and debts", exact: true })
    .click();
  await ui(
    page.getByRole("heading", { name: "Net worth and debts", exact: true }),
  ).toBeVisible();
  expect(reads).toEqual({ home: 1, worth: 1 });
});

async function openAssetDialog() {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  await page.goto(`${e2e().origin}/app/investments`);
  await page.getByRole("button", { name: "New asset", exact: true }).click();
  return page;
}
const submit = (page: Page) =>
  page.getByRole("button", { name: "Register asset", exact: true }).click();
const name = (page: Page) => page.getByLabel("Name", { exact: true });
const assets = "**/api/investments/assets";

describe("new asset dialog", () => {
  it("points to the missing field without sending", async () => {
    const page = await openAssetDialog();
    await submit(page);
    await ui(name(page)).toBeFocused();
    await ui(name(page)).toHaveAttribute("aria-invalid", "true");
  });
  it("keeps the draft and stays usable when the request fails", async () => {
    const page = await openAssetDialog();
    await name(page).fill("Ativo sintético");
    await page.route(assets, async (route) => {
      if (route.request().method() === "POST")
        await route.fulfill({ status: 503, json: {} });
      else await route.continue();
    });
    await submit(page);
    await ui(
      page.getByRole("dialog", { name: "New asset", exact: true }),
    ).toBeVisible();
    // Scoped to the dialog: the framework's route announcer also has the alert role.
    await ui(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    await ui(name(page)).toHaveValue("Ativo sintético");
  });
  it("cannot be dismissed while saving, and shows the asset afterwards", async () => {
    const page = await openAssetDialog();
    await name(page).fill("Ativo sintético");
    let finish!: () => void;
    const held = new Promise<void>((done) => {
      finish = done;
    });
    await page.route(assets, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await submit(page);
    await ui(
      page.getByRole("button", { name: "Close", exact: true }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await ui(
      page.getByRole("dialog", { name: "New asset", exact: true }),
    ).toBeVisible();
    finish();
    await ui(
      page.getByRole("link", { name: /^Ativo sintético/u }),
    ).toBeVisible();
    await ui(page).toHaveURL(/\/app\/investments$/u);
  });
});

it("keeps investment charts and their exact values without the disclosure action", async () => {
  const { context, page } = await signedIn();
  const broker = await seedAccount(context, { type: "investment" });
  const { post } = api(context);
  const { asset } = await post(
    "/api/investments/assets",
    {
      name: "Ação sintética",
      ticker: "VINT3",
      assetClass: "stock",
      listed: true,
      currency: "BRL",
    },
    201,
  );
  const today = todayInBrazil();
  await post("/api/investments/operations", {
    assetId: asset.id,
    accountId: broker.id,
    type: "buy",
    date: today,
    quantity: "10",
    unitPrice: "15",
    costs: "0",
    note: "",
    recordQuote: true,
  });
  await page.goto(`${e2e().origin}/app/investments`);
  await ui(page.locator('[data-chart-graphic="portfolio"]')).toBeVisible();
  await ui(page.locator('[data-chart-graphic="allocation"]')).toBeVisible();
  await ui(
    page.getByText("Ver valores e registros", { exact: true }),
  ).toHaveCount(0);
  await ui(
    page.getByRole("table", { name: "Alocação por classe" }),
  ).toContainText(/150,00/u);
  await page.goto(`${e2e().origin}/app/investments/net-worth`);
  await ui(page.locator('[data-chart-graphic="net-worth"]')).toBeVisible();
  await ui(
    page.getByText("Ver valores e registros", { exact: true }),
  ).toHaveCount(0);
  await ui(
    page.getByRole("table", { name: "Evolução do patrimônio" }),
  ).toContainText(/150,00/u);
});

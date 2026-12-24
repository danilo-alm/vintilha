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
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";

setupBrowser();

it("computes the portfolio and net worth from synced entities while moving between the two pages", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  const reads = watchEntityReads(page);
  await page.goto(`${origin}/app/investments`);
  await ui(
    page.getByRole("heading", { name: "Investments", exact: true }),
  ).toBeVisible();
  const worth = () =>
    page.getByRole("link", { name: "Net worth and debts", exact: true });
  await worth().click();
  await ui(
    page.getByRole("heading", { name: "Net worth and debts", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Back to investments", exact: true })
    .click();
  await ui(
    page.getByRole("heading", { name: "Investments", exact: true }),
  ).toBeVisible();
  await worth().click();
  await ui(
    page.getByRole("heading", { name: "Net worth and debts", exact: true }),
  ).toBeVisible();
  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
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
  page.getByRole("button", { name: "Save asset", exact: true }).click();
const name = (page: Page) => page.getByLabel("Name", { exact: true });
const go = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true }).click();
/** Without a ticker: name and type, up to the review. */
async function answer(page: Page) {
  await go(page, "Skip for now");
  await name(page).fill("Ativo sintético");
  await go(page, "Continue");
  await go(page, "Other");
}
const assets = "**/api/investments/assets";

describe("new asset dialog", () => {
  it("points to the missing field without sending", async () => {
    const page = await openAssetDialog();
    const sent: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") sent.push(request.url());
    });
    await go(page, "Skip for now");
    await go(page, "Continue");
    await ui(name(page)).toBeFocused();
    await ui(name(page)).toHaveAttribute("aria-invalid", "true");
    expect(sent.filter((url) => url.includes("/investments/"))).toEqual([]);
  });
  it("keeps the draft and stays usable when the request fails", async () => {
    const page = await openAssetDialog();
    await answer(page);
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
    await ui(page.getByRole("button", { name: /^Name/u })).toContainText(
      "Ativo sintético",
    );
  });
  it("cannot be dismissed while saving, and shows the asset afterwards", async () => {
    const page = await openAssetDialog();
    await answer(page);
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
  await ui(
    page.getByText("Ver valores e registros", { exact: true }),
  ).toHaveCount(0);
  await ui(
    page.getByRole("region", { name: "Valor de mercado" }),
  ).toContainText(/Ação\s*100%\s*R\$\s*150,00/u);
  await page.goto(`${e2e().origin}/app/investments/net-worth`);
  await ui(page.locator('[data-chart-graphic="net-worth"]')).toBeVisible();
  await ui(
    page.getByText("Ver valores e registros", { exact: true }),
  ).toHaveCount(0);
  await ui(
    page.getByRole("table", { name: "Evolução do patrimônio" }),
  ).toContainText(/150,00/u);
});

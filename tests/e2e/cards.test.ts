import { expect, it } from "vitest";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

it("creates a card and splits a purchase into exact installments", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const month = todayInBrazil().slice(0, 7);
  let collectionReads = 0;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      request.method() === "GET" &&
      url.pathname === "/api/cards/collection" &&
      url.searchParams.get("month") === month
    )
      collectionReads += 1;
  });
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  await page.goto(`${origin}/app/cards/new`);
  await page
    .getByLabel("Card nickname", { exact: true })
    .fill("Cartão sintético");
  await page.getByLabel("Closing day", { exact: true }).fill("10");
  await page.getByLabel("Due day", { exact: true }).fill("17");
  const created = page.waitForResponse(
    (response) =>
      response.url() === `${origin}/api/cards` &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save card", exact: true }).click();
  expect((await created).status()).toBe(201);
  await ui(
    page.getByRole("heading", { name: "Cartão sintético", exact: true }),
  ).toBeVisible();

  await page.goto(`${origin}/app/cards?month=${month}`);
  const cardLink = page.getByRole("link", { name: /Cartão sintético/u });
  await ui(cardLink).toBeVisible();
  expect(collectionReads).toBe(1);
  await cardLink.click();
  await page.getByRole("link", { name: "Back to cards", exact: true }).click();
  await ui(page.getByRole("link", { name: /Cartão sintético/u })).toBeVisible();
  expect(collectionReads).toBe(1);

  await page.getByRole("link", { name: /Cartão sintético/u }).click();
  await page.getByRole("button", { name: "New entry", exact: true }).click();
  await page
    .getByLabel("Description", { exact: true })
    .fill("Compra sintética");
  await page.getByLabel("Total amount (R$)", { exact: true }).fill("10000");
  await page.getByLabel("Number of installments", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await ui(
    page.getByText("Recorded. Invoices were recalculated."),
  ).toBeVisible();
  await ui(page.getByText(/33\.34/u).first()).toBeVisible();
  await page.getByRole("link", { name: "Back to cards", exact: true }).click();
  await ui(page.getByRole("link", { name: /Cartão sintético/u })).toBeVisible();
  expect(collectionReads).toBe(2);
});

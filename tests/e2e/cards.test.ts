import { expect, it } from "vitest";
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
});

import { expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";

setupBrowser();

it("creates a card and splits a purchase into exact installments", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const reads = watchEntityReads(page);
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  await page.goto(`${origin}/app/cards/new`);
  const tap = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await tap("Not on the list");
  await page.getByLabel("Card name", { exact: true }).fill("Cartão sintético");
  await page.getByLabel("Closes on day", { exact: true }).fill("10");
  await page.getByLabel("Due on day", { exact: true }).fill("17");
  const created = page.waitForResponse(
    (response) =>
      response.url() === `${origin}/api/cards` &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create card", exact: true }).click();
  expect((await created).status()).toBe(201);
  await ui(
    page.getByRole("heading", { name: "Cartão sintético", exact: true }),
  ).toBeVisible();

  // Navigate inside the tab: a reload would start a new entity store.
  await page
    .getByRole("main")
    .getByRole("link", { name: "Cards", exact: true })
    .click();
  const cardLink = page.getByRole("link", {
    name: "Cartão sintético",
    exact: true,
  });
  await ui(cardLink).toBeVisible();
  await cardLink.click();
  await ui(
    page.getByRole("button", { name: "New transaction", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Cards", exact: true })
    .click();
  await ui(
    page.getByRole("link", { name: "Cartão sintético", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Cartão sintético", exact: true })
    .click();
  await ui(
    page.getByRole("button", { name: "New transaction", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "New transaction", exact: true })
    .click();
  await page
    .getByLabel("Description", { exact: true })
    .fill("Compra sintética");
  await page.getByLabel("Amount", { exact: true }).fill("10000");
  await page
    .getByRole("combobox", { name: "Installments", exact: true })
    .click();
  await page.getByRole("option", { name: "3x", exact: true }).click();
  await page
    .getByRole("button", { name: /^Save (expense|purchase|transaction)$/u })
    .click();
  await ui(
    page.getByText("Recorded. Statements were recalculated."),
  ).toBeVisible();
  await ui(page.getByText(/33\.34/u).first()).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Cards", exact: true })
    .click();
  await ui(
    page.getByRole("link", { name: "Cartão sintético", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Cartão sintético", exact: true })
    .click();
  await ui(
    page.getByRole("button", { name: "New transaction", exact: true }),
  ).toBeVisible();
  // Each invoice holds one installment; later ones stay in the collapsed
  // future invoices. The current one shows its purchases without a click (D-78).
  await page
    .getByRole("link", { name: /Compra sintética/u })
    .first()
    .click();
  await ui(
    page.getByRole("heading", { name: "Compra sintética", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Cartão sintético", exact: true })
    .first()
    .click();
  await ui(
    page.getByRole("heading", { name: "Cartão sintético", exact: true }),
  ).toBeVisible();
  // Collection, card and charge screens compute from synced entities, each loaded once.
  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
});

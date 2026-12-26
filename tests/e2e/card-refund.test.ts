import { it } from "vitest";
import {
  applyDisplay,
  e2e,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedFinancialSpace } from "./support/seed";

setupBrowser();

it("refunds a purchase from its own page, starting on the current statement of the card", async () => {
  const { context, page } = await signedIn({ hasTouch: true, isMobile: true });
  const { card } = await seedFinancialSpace(context);
  await applyDisplay(context, page, {
    locale: "pt-BR",
    theme: "light",
    width: 390,
  });
  await page.goto(`${e2e().origin}/app/cards/${card.id}`);
  // The purchases of the current statement are there without opening anything.
  await page
    .locator(`a[href*="/app/cards/${card.id}/charges/"]:visible`)
    .first()
    .click();
  await page
    .getByRole("button", { name: "Registrar estorno", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Registrar estorno" });
  await dialog.getByRole("button", { name: /^Salvar/u }).click();
  await ui(dialog).toHaveCount(0);
  await ui(
    page.getByRole("heading", { name: "Estornos desta compra" }),
  ).toBeVisible();
  await ui(
    page.getByRole("link", { name: /Estorno de Compra sintética/u }),
  ).toHaveCount(1);
  // Nothing is left of it, so there is nothing more to refund.
  await ui(
    page.getByRole("button", { name: "Registrar estorno", exact: true }),
  ).toHaveCount(0);
});

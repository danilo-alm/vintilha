import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { it } from "vitest";
import { addMonths } from "@/modules/cards/domain/card";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  api,
  applyDisplay,
  displayName,
  displays,
  e2e,
  expectAccessible,
  expectNoOverflow,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

it("finds a purchase in every statement and shows its history by month", async () => {
  const { context, page } = await signedIn();
  const { post } = api(context);
  const account = await seedAccount(context);
  const { card } = await post(
    "/api/cards",
    {
      nickname: "Cartão sintético",
      institutionId: "nubank",
      last4: "1234",
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "5000.00",
      payAccountId: account.id,
      currency: "BRL",
    },
    201,
  );
  const month = todayInBrazil().slice(0, 7);
  const shop = "Doceria Sintética da Vila dos Ipês Amarelos";
  const buy = async (description: string, back: number, amount: string) =>
    post(
      `/api/cards/${card.id}/charges`,
      {
        requestId: randomUUID(),
        details: {
          kind: "purchase",
          date: `${addMonths(month, -back)}-01`,
          description,
          merchant: "",
          amount,
          installments: 1,
          installmentNumber: null,
          firstCycle: addMonths(month, -back),
          categoryId: null,
          refundOf: null,
        },
      },
      201,
    );
  await buy(shop, 0, "18.40");
  await buy(shop, 0, "1234567.89");
  await buy(shop, 1, "22.00");
  await buy(shop, 3, "31.10");
  await buy("Farmácia", 0, "35.90");
  const main = page.locator("#main");
  const pictures = "test-results/e2e/card-search";
  await mkdir(pictures, { recursive: true });
  for (const display of displays) {
    const en = display.locale === "en";
    const name = displayName(display).replaceAll(" ", "-");
    await applyDisplay(context, page, display);
    await page.goto(`${e2e().origin}/app/cards/${card.id}?invoice=${month}`);
    await main.getByRole("searchbox").fill("doceria sintetica");
    await ui(main.getByRole("link", { name: shop })).toHaveCount(2);
    await main.getByText(en ? "All (4)" : "Todas (4)", { exact: true }).click();
    await ui(main.getByRole("link", { name: shop })).toHaveCount(4);
    await expectNoOverflow(page);
    await expectAccessible(page);
    await page.screenshot({
      path: `${pictures}/${name}-search.png`,
      fullPage: true,
    });
    await main.getByRole("link", { name: shop }).first().click();
    const history = main.getByRole("region", {
      name: `${en ? "With" : "Com"} ${shop}`,
    });
    await ui(history).toBeVisible();
    await ui(history.getByRole("listitem")).not.toHaveCount(0);
    await expectNoOverflow(page);
    await expectAccessible(page);
    await page.screenshot({
      path: `${pictures}/${name}-history.png`,
      fullPage: true,
    });
    // The search is still there on the way back.
    await page.goBack();
    await ui(main.getByRole("link", { name: shop })).toHaveCount(4);
  }
});

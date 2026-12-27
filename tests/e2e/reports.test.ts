import { it } from "vitest";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  applyDisplay,
  e2e,
  expectNoOverflow,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

it.each([320, 1440])(
  "opens the other totals in place and leads to the cards of the month at %i",
  async (width) => {
    const { context, page } = await signedIn();
    await seedAccount(context);
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width,
    });
    await page.goto(`${e2e().origin}/app/reports`);
    const totals = page.getByRole("region", { name: "Totais" }).first();
    await ui(totals.getByText("Sobra do que entrou")).toBeVisible();
    const last = totals.getByText("Pagamentos de fatura");
    await ui(last).toBeHidden();
    const more = totals.getByRole("button", { name: "Mais 5 totais" });
    await ui(async () => {
      if ((await more.getAttribute("aria-expanded")) === "false")
        await more.click();
      await ui(last).toBeVisible({ timeout: 500 });
    }).toPass();
    await expectNoOverflow(page);
    await page.getByRole("link", { name: /^Cartões em / }).click();
    await page.waitForURL(`**/app/cards?month=${todayInBrazil().slice(0, 7)}`);
  },
);

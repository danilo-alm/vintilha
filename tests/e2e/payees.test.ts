import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoOverflow,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount, seedEntry } from "./support/seed";

setupBrowser();

it("suggests a payee already used and gathers its account and card records", async () => {
  const { context, page } = await signedIn();
  const { post } = api(context);
  const account = await seedAccount(context);
  await seedEntry(context, account.id, {
    amount: "10.00",
    description: "Pão",
    payee: "Padaria do Zé",
  });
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
  await post(
    `/api/cards/${card.id}/charges`,
    {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: todayInBrazil(),
        description: "Bolo",
        merchant: "PADARIA DO ZE",
        amount: "20.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: todayInBrazil().slice(0, 7),
        categoryId: null,
        refundOf: null,
      },
    },
    201,
  );
  await applyDisplay(context, page, {
    locale: "pt-BR",
    theme: "light",
    width: 390,
  });
  await page.goto(`${e2e().origin}/app/transactions`);
  await page
    .getByRole("button", { name: /novo lançamento/iu })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /valor/iu }).fill("5,00");
  const description = dialog.getByRole("combobox", { name: "Descrição" });
  // The names come with the background load, so the list may follow the typing.
  await description.pressSequentially("pad");
  await page.getByRole("option", { name: /padaria/iu }).click();
  await ui(description).toHaveValue(/padaria do z/iu);
  await description.press("End");
  await description.pressSequentially(", café");
  await ui(dialog.getByRole("combobox", { name: "Favorecido" })).toHaveValue(
    /padaria do z/iu,
  );
  await dialog.getByRole("button", { name: /salvar/iu }).click();
  await ui(dialog).toBeHidden();

  await page.goto(`${e2e().origin}/app/transactions/payees`);
  const cards = page.getByRole("link", { name: /padaria do z/iu });
  await ui(cards).toHaveCount(1);
  await cards.click();
  await ui(page).toHaveURL(/\/app\/transactions\/payees\/view\?name=/u);
  const main = page.locator("#main");
  await ui(main).toContainText("35,00");
  for (const name of ["Pão", "Bolo", /, café$/u])
    await ui(main.getByRole("link", { name })).toBeVisible();
  await expectNoOverflow(page);
  await expectAccessible(page);
  await main.getByRole("link", { name: "Bolo" }).click();
  await ui(page).toHaveURL(new RegExp(`/app/cards/${card.id}/charges/`, "u"));
  expect(page.url()).toContain("/charges/");
});

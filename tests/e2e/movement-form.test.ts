import { expect, it } from "vitest";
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

async function start() {
  const { context, page } = await signedIn();
  const { post } = api(context);
  const home = await seedAccount(context, { nickname: "Conta da casa" });
  const usual = await seedAccount(context, { nickname: "Conta de sempre" });
  await seedEntry(context, usual.id, {
    amount: "10.00",
    description: "Pão",
    payee: "Padaria do Zé",
  });
  const { card } = await post(
    "/api/cards",
    {
      nickname: "Cartão sintético",
      institutionId: null,
      last4: null,
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: null,
      payAccountId: home.id,
      currency: "BRL",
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
  const line = (name: string) =>
    dialog.getByRole("combobox", { name, exact: true });
  return {
    page,
    dialog,
    line,
    card,
    choose: async (name: string, option: string | RegExp) => {
      await line(name).click();
      await page.getByRole("option", { name: option }).click();
    },
    save: async () => {
      await dialog.getByRole("button", { name: "Salvar lançamento" }).click();
      await ui(dialog).toBeHidden();
    },
  };
}

it("adds a common expense with the keyboard already on the amount", async () => {
  const { page, dialog, line, save } = await start();
  await ui(dialog.getByLabel("Valor", { exact: true })).toBeFocused();
  await ui(line("De onde saiu")).toContainText("Conta de sempre");
  await page.keyboard.type("4590");
  await page.keyboard.press("Enter");
  await ui(line("Descrição")).toBeFocused();
  await page.keyboard.type("pad");
  await page.getByRole("option", { name: /padaria/iu }).click();
  await expectNoOverflow(page);
  await expectAccessible(page);
  await save();
  const saved = page.locator("main li").filter({ hasText: "45,90" }).first();
  await ui(saved).toContainText(/padaria do z/iu);
  await ui(saved).toContainText("Conta de sempre");
});

it("adds a purchase in installments on a card from the same form", async () => {
  const { page, dialog, line, card, choose, save } = await start();
  await dialog.getByLabel("Valor", { exact: true }).fill("10000");
  await line("Descrição").fill("Tênis");
  await choose("De onde saiu", /Cartão sintético/u);
  // On the smallest phone the save button still shares the row of the others.
  await page.setViewportSize({ width: 320, height: 640 });
  const button = dialog.getByRole("button", { name: "Salvar lançamento" });
  for (const name of ["Parcelar", "Mais"])
    expect((await line(name).boundingBox())!.y).toBeCloseTo(
      (await button.boundingBox())!.y,
      -1,
    );
  await choose("Parcelar", /^3x$/u);
  await ui(line("Parcelas")).toBeFocused();
  await ui(line("Parcelas")).toContainText(/33,34.*2x.*33,33/u);
  await save();
  await page.goto(`${e2e().origin}/app/cards/${card.id}`);
  await ui(page.getByText(/33,34/u).first()).toBeVisible();
});

it("moves money between the two accounts with a tap and the amount", async () => {
  const { page, dialog, line, choose, save } = await start();
  await dialog.getByText("Transferi", { exact: true }).click();
  await ui(dialog.getByLabel("Valor", { exact: true })).toBeFocused();
  await page.keyboard.type("5000");
  await choose("De", "Conta de sempre");
  await ui(line("Para")).toContainText("Conta da casa");
  await save();
  await ui(
    page
      .getByRole("link", { name: "Transferência para Conta da casa" })
      .first(),
  ).toBeVisible();
});

it("keeps what was typed when closed, and opens a detail in its place", async () => {
  const { page, dialog, line, choose, save } = await start();
  await dialog.getByLabel("Valor", { exact: true }).fill("2000");
  await line("Descrição").fill("Mercado");
  await choose("Mais", "Notas");
  await ui(dialog.getByLabel("Notas")).toBeFocused();
  await page.keyboard.type("Com recibo");
  await page.keyboard.press("Escape");
  await ui(dialog).toBeHidden();
  await page
    .getByRole("button", { name: /novo lançamento/iu })
    .first()
    .click();
  await ui(dialog.getByLabel("Notas")).toHaveValue("Com recibo");
  await save();
  await page.getByRole("link", { name: "Mercado", exact: true }).click();
  await ui(page.getByText("Com recibo")).toBeVisible();
  expect(page.url()).toContain("/app/transactions/");
});

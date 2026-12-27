import { randomUUID } from "node:crypto";
import { describe, it } from "vitest";
import {
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoOverflow,
  openContext,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

const phone = { locale: "pt-BR", theme: "light", width: 390 } as const;

// What someone needs before the numbers mean anything: a balance and categories, without leaving the form.
describe("first steps", () => {
  it("goes from the sign-in screen to a new account's empty space", async () => {
    const context = await openContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/login`);
    await page.getByRole("link", { name: "Criar conta", exact: true }).click();
    await ui(page).toHaveURL(/\/register$/u);
    await expectNoOverflow(page);
    await expectAccessible(page);
    const email = `cadastro-${randomUUID()}@synthetic.invalid`;
    const fill = async () => {
      await page.getByLabel("Nome", { exact: true }).fill("Pessoa Sintética");
      await page.getByLabel("E-mail", { exact: true }).fill(email);
      await page
        .getByLabel("Senha", { exact: true })
        .fill("uma frase sintética");
      await page
        .getByRole("button", { name: "Criar conta", exact: true })
        .click();
    };
    await fill();
    await ui(page).toHaveURL(/\/app$/u);
    await ui(
      page.getByRole("heading", { name: "Início", level: 1 }),
    ).toBeVisible();
    await page.waitForLoadState("load");
    // Someone already signed in has nothing to do here.
    await page.goto(`${e2e().origin}/register`);
    await ui(page).toHaveURL(/\/app$/u);
    // The open app would answer the lost session with its own navigation, over the next one.
    await page.goto("about:blank");
    await context.clearCookies({ name: /session/u });
    await page.goto(`${e2e().origin}/register`);
    await fill();
    await ui(
      page.getByText("Já existe uma conta com este e-mail."),
    ).toBeVisible();
  });

  it("creates the account with today's balance and shows what is free to spend", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/app/accounts`);
    await page.getByRole("button", { name: "Nova conta", exact: true }).click();
    // Opened from the empty state, whose text is centered; the dialog's is not.
    await ui(page.getByRole("dialog")).toHaveCSS("text-align", "start");
    await page
      .getByRole("button", { name: "Dinheiro na mão ou outra", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Conta corrente", exact: true })
      .click();
    await page.getByLabel("Nome", { exact: true }).fill("Conta sintética");
    await page.getByLabel(/^Quanto há nela hoje/u).pressSequentially("1500");
    await page
      .getByRole("button", { name: "Criar conta", exact: true })
      .click();
    await ui(page.getByRole("dialog")).toHaveCount(0);
    await ui(page.getByText(/R\$\s*1\.500,00/u).first()).toBeVisible();
    await page.goto(`${e2e().origin}/app/planning`);
    const free = page
      .locator("article, section, a, div")
      .filter({ hasText: /^Livre para gastar/u })
      .first();
    await ui(free).toContainText(/1\.500,00/u);
    await expectNoOverflow(page);
  });

  it("adds ready-made categories inside a new entry, keeping what was typed", async () => {
    const { context, page } = await signedIn();
    await seedAccount(context);
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/app/transactions/new`);
    const description = page.getByLabel("Descrição", { exact: true });
    await description.fill("Compra sintética");
    await page
      .getByRole("button", { name: "Usar categorias prontas", exact: true })
      .click();
    await ui(
      page.getByRole("button", { name: "Usar categorias prontas" }),
    ).toHaveCount(0);
    await ui(description).toHaveValue("Compra sintética");
    await ui(
      page.getByRole("button", { name: "Mercado", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Categoria", exact: true })
      .click();
    await ui(
      page.getByRole("option", { name: "Mercado", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Buscar categoria" })
      .fill("eletro");
    await page
      .getByRole("option", { name: "Compras / Eletrônicos", exact: true })
      .click();
    await ui(
      page.getByRole("button", {
        name: "Compras / Eletrônicos",
        pressed: true,
      }),
    ).toBeVisible();
  });
});

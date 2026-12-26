import { expect, it } from "vitest";
import type { Page } from "@playwright/test";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoLeftover,
  expectNoOverflow,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

const phone = { locale: "pt-BR", theme: "light", width: 390 } as const;
const tap = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true }).click();
const heading = (page: Page, name: string) =>
  ui(page.getByRole("heading", { name, exact: true })).toBeVisible();
/** The two days of the statement, on the second step of a card. */
const bill = async (page: Page, closing: string, due: string) => {
  await page.getByLabel("Fecha no dia", { exact: true }).fill(closing);
  await page.getByLabel("Vence no dia", { exact: true }).fill(due);
};
/** Room of the dialog: nothing wider than it, at any step. */
const fits = async (page: Page) => {
  await expectNoOverflow(page);
  expect(
    await page
      .getByRole("dialog")
      .locator("[data-dialog-body]")
      .evaluate((body) => body.scrollWidth <= body.clientWidth),
  ).toBe(true);
  await expectNoLeftover(page.getByRole("dialog"));
};

it("creates a card step by step, with the back of the browser undoing one at a time", async () => {
  const { context, page } = await signedIn();
  await seedAccount(context);
  await applyDisplay(context, page, phone);
  // Something behind, to notice a back that leaves the page.
  await page.goto(`${e2e().origin}/app/accounts`);
  await page.goto(`${e2e().origin}/app/cards`);
  await page
    .getByRole("button", { name: "Novo cartão", exact: true })
    .first()
    .click();
  await heading(page, "De que banco é o cartão?");
  await expectAccessible(page, "card, bank");
  await tap(page, "Caixa");
  await page.getByLabel("Fecha no dia", { exact: true }).fill("28");
  await fits(page);

  await page.goBack();
  await heading(page, "De que banco é o cartão?");
  await page.goBack();
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page).toHaveURL(/\/app\/cards$/u);

  // Closed halfway, nothing was lost.
  await page
    .getByRole("button", { name: "Novo cartão", exact: true })
    .first()
    .click();
  await ui(page.getByText("Seus dados continuam aqui.")).toBeVisible();
  await page.getByLabel("Buscar banco pelo nome").fill("nu");
  await tap(page, "Nubank");
  await ui(page.getByLabel("Fecha no dia", { exact: true })).toHaveValue("28");
  await page.getByLabel("Vence no dia", { exact: true }).fill("5");
  await page
    .getByLabel("Limite", { exact: true })
    .pressSequentially("999999999999,99");
  await ui(page.getByText(/^Compras até 28 de/u)).toBeVisible();
  await fits(page);
  await expectAccessible(page, "card, its bill");
  await tap(page, "Criar cartão");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page.getByRole("link", { name: "Cartão Nubank" })).toBeVisible();
  // No step stays in the history: one back leaves for the page of before.
  await page.goBack();
  await ui(page).toHaveURL(/\/app\/accounts$/u);
});

it("creates a card on its own page and lands on it, without the steps behind", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, { ...phone, width: 1440 });
  await page.goto(`${e2e().origin}/app/cards`);
  await page.goto(`${e2e().origin}/app/cards/new`);
  await page.getByLabel("Buscar banco pelo nome").fill("inter");
  await page.keyboard.press("Enter");
  await bill(page, "3", "10");
  await tap(page, "Criar cartão");
  await ui(page).toHaveURL(/\/app\/cards\/[0-9a-f-]{36}$/u);
  await ui(
    page.getByRole("heading", { name: "Cartão Inter", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await ui(page).toHaveURL(/\/app\/cards\/new$/u);
  await page.goBack();
  await ui(page).toHaveURL(/\/app\/cards$/u);
});

it("changes the days of a card only from the chosen statement", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, phone);
  await page.goto(`${e2e().origin}/app/cards/new`);
  await tap(page, "Nubank");
  await bill(page, "28", "5");
  await tap(page, "Criar cartão");
  await tap(page, "Mais opções do cartão");
  await page.getByRole("menuitem", { name: "Editar cartão" }).click();
  await page.getByLabel("Vence no dia", { exact: true }).fill("10");
  await ui(
    page.getByRole("combobox", { name: /Novas datas valem a partir/u }),
  ).toBeVisible();
  await ui(
    page.getByText("Só as datas mudam.", { exact: false }),
  ).toBeVisible();
  await fits(page);
  await expectAccessible(page, "card, statement days");
  await tap(page, "Salvar cartão");
  await ui(page.getByText("Cartão salvo.", { exact: true })).toBeVisible();
  await ui(page.getByRole("dialog")).toHaveCount(0);
});

it("registers a debt with its installments and shows it among the debts", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, { ...phone, width: 320, height: 568 });
  await page.goto(`${e2e().origin}/app/investments/net-worth`);
  await tap(page, "Adicionar bem ou dívida");
  await tap(page, "Uma dívida");
  await tap(page, "Empréstimo");
  await page.getByLabel("Nome", { exact: true }).fill("Dívida sintética");
  await page.keyboard.press("Enter");
  await page
    .getByLabel("Valor atual", { exact: true })
    .pressSequentially("2400");
  await page.keyboard.press("Enter");
  await tap(page, "Sim, em parcelas");
  await page
    .getByRole("textbox", { name: "Valor da parcela" })
    .pressSequentially("300");
  await page.keyboard.press("Enter");
  await page.getByLabel("Parcelas restantes").fill("8");
  await page.keyboard.press("Enter");
  await heading(page, "Quando vence a próxima?");
  // The answers above do not push the question out of sight.
  await ui(
    page.getByRole("heading", { name: "Quando vence a próxima?" }),
  ).toBeInViewport();
  await ui(
    page.getByRole("gridcell", { name: /, 15 de /u }).first(),
  ).toBeInViewport();
  await fits(page);
  await expectAccessible(page, "debt, next due");
  await tap(page, "Próximo mês");
  await page
    .getByRole("gridcell", { name: /, 15 de /u })
    .first()
    .click();
  await heading(page, "Confira e salve");
  await fits(page);
  await tap(page, "Salvar");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page.getByText("Dívida sintética").first()).toBeVisible();
});

it("keeps the last step of an account compact on a computer", async () => {
  const { context, page } = await signedIn();
  await seedAccount(context);
  await applyDisplay(context, page, { ...phone, width: 1440, height: 900 });
  await page.goto(`${e2e().origin}/app/accounts`);
  await tap(page, "Nova conta");
  const dialog = page.getByRole("dialog");
  await heading(page, "Onde fica este dinheiro?");
  const before = (await dialog.boundingBox())!;
  await tap(page, "Caixa");
  await heading(page, "Que tipo de conta é?");
  await tap(page, "Poupança");
  await heading(page, "Caixa, poupança");
  const box = async (name: string) =>
    (await page.getByRole("button", { name, exact: true }).boundingBox())!;
  const [card, save, back] = [
    (await dialog.boundingBox())!,
    await box("Criar conta"),
    await box("Voltar"),
  ];
  // The header stays where it was, and the card ends with its content.
  expect(card.y).toBeCloseTo(before.y, 0);
  expect(card.y + card.height - (save.y + save.height)).toBeLessThan(40);
  // Saving sits beside going back, not on a line of its own.
  expect(save.y + save.height / 2).toBeCloseTo(back.y + back.height / 2, 0);
  // The explanation waits behind the help button.
  const help = page.getByText(
    /^Opcional. O valor que o aplicativo do banco mostra/u,
  );
  await ui(help).toBeHidden();
  await page.getByRole("button", { name: /Quanto há nela hoje/u }).click();
  await ui(help).toBeVisible();
});

it("creates an account on the narrowest phone, with nothing past the edge", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, { ...phone, width: 320, height: 568 });
  await page.goto(`${e2e().origin}/app/accounts`);
  await page
    .getByRole("button", { name: "Nova conta", exact: true })
    .first()
    .click();
  await fits(page);
  await tap(page, "Caixa");
  await heading(page, "Que tipo de conta é?");
  await fits(page);
  await tap(page, "Conta corrente");
  await heading(page, "Caixa, conta corrente");
  await fits(page);
  // A button inside the dialog keeps its words, whatever the page does to its own actions.
  await ui(
    page.getByRole("button", { name: "Voltar", exact: true }),
  ).not.toHaveCSS("font-size", "0px");
  await page
    .getByLabel(/^Quanto há nela hoje/u)
    .pressSequentially("999999999999,99");
  await page.getByLabel("Está no negativo", { exact: true }).check();
  await fits(page);
  await expectAccessible(page, "account, review");
  await tap(page, "Criar conta");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page.getByRole("link", { name: "Conta Caixa" })).toBeVisible();

  // A card comes first from the banks the person already has.
  await page.goto(`${e2e().origin}/app/cards/new`);
  await heading(page, "De que banco é o cartão?");
  await ui(page.getByLabel("Buscar banco pelo nome")).not.toBeFocused();
  await fits(page);
  await expectAccessible(page, "card, own banks");
  await ui(
    page.getByRole("button", { name: "Nubank", exact: true }),
  ).toBeVisible();
  await tap(page, "Caixa");
  await fits(page);
});

it("updates what is still owed, line by line, without leaving the dialog", async () => {
  const { context, page } = await signedIn();
  const { post } = api(context);
  await post(
    "/api/investments/items",
    {
      side: "liability",
      kind: "loan",
      name: "Dívida sintética",
      value: "900.00",
      valueDate: "2026-10-01",
      principal: null,
      note: "",
      debt: null,
    },
    201,
  );
  await applyDisplay(context, page, phone);
  await page.goto(`${e2e().origin}/app/investments/net-worth`);
  await page.getByText("Detalhes", { exact: true }).first().click();
  await tap(page, "Atualizar valor");
  await page.getByRole("button", { name: /^Falta pagar/u }).click();
  const value = page.getByLabel("Valor atual", { exact: true });
  await value.fill("");
  await value.pressSequentially("800");
  await fits(page);
  await tap(page, "Salvar");
  await ui(
    page.getByRole("button", { name: /^Falta pagar.*800,00/u }),
  ).toBeFocused();
  await tap(page, "Fechar");
  await ui(page.getByText(/800,00/u).first()).toBeVisible();
});

it("creates one card when only the answer of the first try was lost", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, phone);
  await page.goto(`${e2e().origin}/app/cards/new`);
  await tap(page, "Nubank");
  await bill(page, "28", "5");
  let lost = false;
  await page.route("**/api/cards", async (route) => {
    if (lost || route.request().method() !== "POST") return route.continue();
    lost = true;
    // The server saves it; the network drops before the answer arrives.
    await route.fetch();
    await route.abort();
  });
  await tap(page, "Criar cartão");
  await ui(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await tap(page, "Criar cartão");
  await ui(page).toHaveURL(/\/app\/cards\/[0-9a-f-]{36}$/u);
  const response = await context.request.get(
    `${e2e().origin}/api/sync/snapshot?collections=cards.cards`,
  );
  const { collections } = await response.json();
  expect(
    (collections["cards.cards"] as { id: string }[]).map(({ id }) => id),
  ).toEqual([new URL(page.url()).pathname.split("/").at(-1)]);
});

it("writes a recurrence as a sentence and shows it in the agenda", async () => {
  const { context, page } = await signedIn();
  await seedAccount(context);
  await applyDisplay(context, page, { ...phone, width: 320, height: 568 });
  await page.goto(`${e2e().origin}/app/planning/agenda`);
  await page
    .getByRole("button", { name: "Nova recorrência", exact: true })
    .first()
    .click();
  const next = () => tap(page, "Continuar");
  await page
    .getByLabel("O que você paga?", { exact: true })
    .fill("Aluguel sintético com um nome bem longo para a frase quebrar");
  await fits(page);
  await expectAccessible(page, "recurrence, what");
  await next();
  const [year, month] = todayInBrazil().split("-").map(Number);
  const due = new Date(Date.UTC(year!, month!, 15)).toISOString();
  await page
    .getByLabel("Quando vence a próxima?", { exact: true })
    .fill(due.slice(0, 10).split("-").reverse().join("/"));
  await next();
  await page
    .getByLabel("Valor", { exact: true })
    .pressSequentially("999999,99");
  await ui(page.getByText(/^A primeira aparece em/u)).toBeVisible();
  await fits(page);
  await expectAccessible(page, "recurrence, complete");
  await tap(page, "Criar recorrência");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page.getByText(/^Aluguel sintético/u).first()).toBeVisible();
});

it("sizes an emergency fund and a yearly bill before saving them", async () => {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, phone);
  await page.goto(`${e2e().origin}/app/planning/goals`);
  const start = () =>
    page
      .getByRole("button", { name: "Nova meta", exact: true })
      .first()
      .click();
  await start();
  await page.getByRole("button", { name: /^Ter uma reserva/u }).click();
  await tap(page, "6 meses");
  await page
    .getByLabel("Quanto você gasta em um mês", { exact: true })
    .pressSequentially("1000");
  await ui(page.getByRole("dialog").getByText(/6\.000,00/u)).toBeVisible();
  await fits(page);
  await tap(page, "Criar meta");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(
    page.getByRole("heading", { name: "Reserva de emergência", exact: true }),
  ).toBeVisible();

  await start();
  await page.getByRole("button", { name: /^Pagar uma conta/u }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Imposto sintético");
  await page
    .getByLabel("Quanto precisa?", { exact: true })
    .pressSequentially("600");
  await tap(page, "Criar meta");
  await ui(page.getByText("Escolha a data do vencimento.")).toBeVisible();
  const [year, month] = todayInBrazil().split("-").map(Number);
  const due = new Date(Date.UTC(year!, month! + 1, 15)).toISOString();
  await page
    .getByLabel("Vence em", { exact: true })
    .fill(due.slice(0, 10).split("-").reverse().join("/"));
  await ui(page.getByText(/por mês$/u).last()).toBeVisible();
  await fits(page);
  await expectAccessible(page, "yearly bill");
  await tap(page, "Criar meta");
  await ui(
    page.getByRole("heading", { name: "Imposto sintético", exact: true }),
  ).toBeVisible();
});

it("sets a limit against the last three months of a category", async () => {
  const { context, page } = await signedIn();
  const { post } = api(context);
  const account = await seedAccount(context);
  const { label } = await post(
    "/api/ledger/labels",
    { type: "category", name: "Mercado sintético", parentId: null },
    201,
  );
  const today = new Date();
  for (const [back, amount] of [
    [3, "100.00"],
    [2, "200.00"],
    [1, "330.00"],
  ] as const) {
    const date = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 10),
    );
    await post(
      "/api/ledger/entries",
      {
        requestId: crypto.randomUUID(),
        details: {
          kind: "expense",
          amount,
          currency: "BRL",
          accountId: account.id,
          destinationAccountId: null,
          date: date.toISOString().slice(0, 10),
          destinationDate: null,
          description: "Compra sintética",
          payee: "",
          notes: "",
          categoryId: label.id,
          tagIds: [],
          status: "posted",
        },
      },
      201,
    );
  }
  await applyDisplay(context, page, phone);
  await page.goto(`${e2e().origin}/app/planning/budgets`);
  await page
    .getByRole("button", { name: "Novo limite", exact: true })
    .first()
    .click();
  await tap(page, "Mercado sintético");
  await ui(page.getByRole("button", { name: /^Usar/u })).toContainText(
    "210,00",
  );
  await page
    .getByLabel("Limite por mês", { exact: true })
    .pressSequentially("200");
  await ui(
    page.getByText("Um dos três últimos meses passaria deste limite."),
  ).toBeVisible();
  await fits(page);
  await expectAccessible(page, "budget, limit");
  await tap(page, "Criar limite");
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(
    page
      .getByRole("main")
      .getByText(/200,00/u)
      .first(),
  ).toBeVisible();
});

import { describe, expect, it } from "vitest";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  setupBrowser,
  ui,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

/** Synthetic tickers answered by tests/e2e/support/fake-brapi.ts. */
async function seedAsset(context: BrowserContext, ticker = "SNTE3") {
  const { post } = api(context);
  await seedAccount(context, {
    nickname: "Corretora sintética",
    type: "investment",
  });
  const { asset } = await post(
    "/api/investments/assets",
    {
      name: `Ativo sintético ${ticker}`,
      ticker,
      assetClass: "stock",
      listed: true,
      currency: "BRL",
    },
    201,
  );
  return asset as { id: string };
}
const dayLabel = (date: string) => {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};
async function fakeBrapiCallCount(path: string) {
  const response = await fetch(`${e2e().brapiOrigin}/__calls`);
  const calls = (await response.json()) as Record<string, number>;
  return calls[path] ?? 0;
}
async function openOperation(page: Page, assetId: string) {
  await page.goto(`${e2e().origin}/app/investments/assets/${assetId}`);
  await page
    .getByRole("button", { name: "Registrar operação", exact: true })
    .click();
  return page.getByRole("dialog", { name: "Registrar operação" });
}

const go = (dialog: Locator, name: string) =>
  dialog.getByRole("button", { name, exact: true }).click();
/** Bought or sold, and how many: up to the question about the price. */
async function untilPrice(
  dialog: Locator,
  quantity: string,
  copy = { buy: "Comprei", quantity: "Quantidade", next: "Continuar" },
) {
  await go(dialog, copy.buy);
  await dialog.getByRole("textbox", { name: copy.quantity }).fill(quantity);
  await go(dialog, copy.next);
}

describe("operation form", () => {
  it("starts from the delayed market price as an editable suggestion", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 360,
    });
    const asset = await seedAsset(context);
    const dialog = await openOperation(page, asset.id);
    await untilPrice(dialog, "2");
    const price = dialog.getByRole("textbox", { name: "Preço unitário" });
    await ui(price).toHaveValue("41,18");
    await ui(price).toHaveAccessibleDescription(
      /^Referência de mercado atrasada · 04\/11, 16:58\./u,
    );
    await ui(dialog).not.toContainText(/brapi/iu);
    // Kept as suggested, it is not the person's quote, so nothing is previewed.
    await ui(dialog.getByText(/cotação manual/u)).toHaveCount(0);
    await expectNoOverflow(page);
    await go(dialog, "Continuar");
    await dialog
      .getByRole("button", { name: "Registrar operação", exact: true })
      .click();
    await ui(dialog).toBeHidden();
    await ui(
      page.getByRole("region", { name: "Cotações" }).getByRole("listitem"),
    ).toHaveCount(0);
  });

  it("keeps a unit price entered before the market lookup and records it directly", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "dark",
      width: 360,
    });
    const asset = await seedAsset(context);
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/market?view=quote", async (route) => {
      await held;
      await route.continue();
    });
    const dialog = await openOperation(page, asset.id);
    await untilPrice(dialog, "2");
    const price = dialog.getByRole("textbox", { name: "Preço unitário" });
    await ui(price).toHaveAccessibleDescription(
      "Buscando referência de mercado…",
    );
    await price.fill("40,9");
    release();
    await ui(price).toHaveAccessibleDescription(
      /Referência de mercado atrasada/u,
    );
    await ui(price).toHaveValue("40,9");
    await go(dialog, "Continuar");
    await dialog
      .getByRole("button", { name: "Registrar operação", exact: true })
      .click();
    await ui(page.getByRole("region", { name: "Cotações" })).toContainText(
      "40,90",
    );
  });

  it("records a buy entered by its traded total and its manual quote for the day", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "dark",
      width: 1440,
    });
    const asset = await seedAsset(context);
    const dialog = await openOperation(page, asset.id);
    await untilPrice(dialog, "3");
    await ui(
      dialog.getByRole("textbox", { name: "Preço unitário" }),
    ).toHaveValue("41,18");
    await dialog
      .getByRole("radiogroup", { name: "Como informar o preço" })
      .getByText("Total negociado", { exact: true })
      .click();
    const total = dialog.getByRole("textbox", {
      name: "Total negociado, sem custos",
    });
    await total.pressSequentially("100");
    await ui(total).toHaveAccessibleDescription(
      /Preço por unidade: R\$\s+33,333333/u,
    );
    await expectAccessible(page, "Formulário de operação por total");
    await go(dialog, "Continuar");
    await dialog
      .getByRole("button", { name: "Registrar operação", exact: true })
      .click();
    const today = dayLabel(todayInBrazil());
    await ui(
      page.getByText(`Operação salva. Cotação manual de ${today} registrada.`),
    ).toBeVisible();
    const quotes = page.getByRole("region", { name: "Cotações" });
    await ui(quotes).toContainText("33,333333");
    await quotes.getByRole("button", { name: /^Cotações/u }).click();
    await ui(quotes.getByRole("listitem")).toContainText("Manual");
  });

  it("preserves the exact traded total when editing a recorded operation", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 768,
    });
    const asset = await seedAsset(context);
    const account = await seedAccount(context, { type: "investment" });
    await api(context).post(
      "/api/investments/operations",
      {
        assetId: asset.id,
        accountId: account.id,
        type: "buy",
        date: todayInBrazil(),
        quantity: "1000000",
        grossTotal: "3.45",
        unitPrice: null,
        costs: "1.50",
        note: "",
      },
      200,
    );
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const row = page.getByRole("listitem").filter({ hasText: /4,95/u });
    await row.getByRole("button", { name: /^Compra/u }).click();
    const dialog = page.getByRole("dialog", { name: /^Editar operação/u });
    await dialog.getByRole("button", { name: /^Preço/u }).click();
    await ui(
      dialog.getByRole("textbox", {
        name: "Total negociado, sem custos",
      }),
    ).toHaveValue("3,45");
    await go(dialog, "Cancelar");
    await go(dialog, "Observação");
    await dialog
      .getByRole("textbox", { name: "Observação (opcional)" })
      .fill("Nota sintética");
    await go(dialog, "Salvar");
    await ui(
      dialog.getByRole("button", { name: /^Observação/u }),
    ).toContainText("Nota sintética");
    await go(dialog, "Fechar");
    await ui(dialog).toBeHidden();
    // The note is part of the details, which open from the line.
    await row.getByRole("button", { name: /^Compra/u }).click();
    await ui(dialog).toContainText("Nota sintética");
    await go(dialog, "Fechar");
    await ui(
      page.getByRole("region", { name: "Cotações" }).getByRole("listitem"),
    ).toHaveCount(0);
  });

  it("keeps the day's existing quote and says so before and after saving", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 768,
    });
    const asset = await seedAsset(context);
    const today = todayInBrazil();
    await api(context).post("/api/investments/quotes", {
      assetId: asset.id,
      date: today,
      price: "39.5",
      nature: "close",
      source: "Nota sintética",
    });
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    await page
      .getByRole("button", { name: "Record trade", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Record trade" });
    await untilPrice(dialog, "1", {
      buy: "I bought",
      quantity: "Quantity",
      next: "Continue",
    });
    const price = dialog.getByRole("textbox", { name: "Unit price" });
    await ui(price).toHaveValue("41.18");
    await price.fill("41");
    const [year, month, day] = today.split("-");
    const shown = `${month}/${day}/${year}`;
    await ui(
      dialog.getByText(`There is already a quote on ${shown}`, {
        exact: false,
      }),
    ).toContainText("39.50, Close): it will be kept.");
    await go(dialog, "Continue");
    await dialog
      .getByRole("button", { name: "Record trade", exact: true })
      .click();
    await ui(
      page.getByText(
        `Trade saved. The ${shown} quote already existed and was kept.`,
      ),
    ).toBeVisible();
    const quotes = page.getByRole("region", { name: "Quotes" });
    await ui(quotes).toContainText("39.50");
    await ui(quotes).not.toContainText("41.00");
  });
});

describe("manual quotes", () => {
  it("offers a manual quote with a normal nature when there is no market price", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 768,
    });
    const asset = await seedAsset(context, "SYNTH3");
    await page.goto(`${e2e().origin}/app/investments/assets/${asset.id}`);
    const quotes = page.getByRole("region", { name: "Quotes" });
    await quotes.getByRole("button", { name: "Add quote" }).click();
    const dialog = page.getByRole("dialog", { name: "Add quote" });
    await dialog.getByRole("textbox", { name: "Unit price" }).fill("27.4");
    await go(dialog, "Continue");
    await dialog.getByText("Adjust", { exact: true }).click();
    await dialog.getByRole("combobox", { name: "Type" }).click();
    await ui(page.getByRole("option")).toHaveText([
      "Manual",
      "Close",
      "Net asset value per share",
    ]);
    await page.getByRole("option", { name: "Close" }).click();
    await expectAccessible(page, "Manual quote form");
    await dialog.getByRole("button", { name: "Add quote" }).click();
    await ui(quotes).toContainText("27.40");
    await quotes.getByRole("button", { name: /^Quotes/u }).click();
    await ui(quotes.getByRole("listitem")).toContainText("Close");
  });
});

describe("asset registration", () => {
  it("fills ticker, name and type from the exchange search", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 360,
    });
    await page.goto(`${e2e().origin}/app/investments`);
    await page.getByRole("button", { name: "Novo ativo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Novo ativo" });
    const ticker = dialog.getByRole("combobox", { name: "Código (ticker)" });
    await ticker.pressSequentially("snte");
    const list = dialog.getByRole("listbox", { name: "Sugestões de código" });
    await ui(list.getByRole("option")).toHaveCount(3);
    expect(await fakeBrapiCallCount("/api/v2/tickers:1")).toBe(1);
    await ui(list.getByRole("option", { name: /SNTE11/u })).toContainText(
      "Unit",
    );
    await expectAccessible(page, "Busca de ativos por código");
    // Whole inside the dialog, or past its edge by a clear margin: never cut by a few pixels.
    const past = await list.evaluate(
      (element) =>
        element.getBoundingClientRect().bottom -
        element.closest("dialog")!.getBoundingClientRect().bottom,
    );
    expect(past <= -11 || past >= 23, `${past} px from the edge`).toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    // The suggestion answers the rest: what it filled is in the review.
    await ui(dialog.getByRole("button", { name: /^Código/u })).toContainText(
      "SNTE11",
    );
    await dialog.getByText("Ajustar", { exact: true }).click();
    await ui(dialog.getByRole("button", { name: /^Nome/u })).toContainText(
      "SINTETICA E2E UNT",
    );
    await ui(dialog.getByRole("combobox", { name: "Tipo" })).toContainText(
      "Unit",
    );
    await dialog.getByRole("button", { name: /^Negociado em bolsa/u }).click();
    await ui(
      page.getByRole("checkbox", { name: "Negociado em bolsa" }),
    ).toBeChecked();
    await expectNoOverflow(page);
    await dialog.getByRole("button", { name: "Salvar ativo" }).click();
    await ui(
      page.getByRole("link", { name: /^SINTETICA E2E UNT/u }),
    ).toBeVisible();
    // Searching again points to the asset just registered instead of a duplicate.
    await page.getByRole("button", { name: "Novo ativo", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Novo ativo" })
      .getByRole("combobox", { name: "Código (ticker)" })
      .pressSequentially("snte11");
    const option = page
      .getByRole("dialog", { name: "Novo ativo" })
      .getByRole("option", { name: /SNTE11/u });
    await ui(option).toContainText("já cadastrado");
    expect(await fakeBrapiCallCount("/api/v2/tickers:1")).toBe(1);
    await option.click();
    await ui(
      page.getByRole("dialog").getByRole("link", { name: "Abrir ativo" }),
    ).toBeVisible();
    await ui(
      page.getByRole("dialog").getByText("SINTETICA E2E UNT"),
    ).toHaveCount(0);
  });
});

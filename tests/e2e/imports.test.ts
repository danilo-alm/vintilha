import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  api,
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";

setupBrowser();

it("lists imports from synced entities and shows a renamed destination without reading the list again", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  const { post } = api(context);
  const account = await seedAccount(context);
  const cardResult = await post(
    "/api/cards",
    {
      nickname: "Cartão original sintético",
      institutionId: "bb",
      last4: "1234",
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: null,
      payAccountId: account.id,
      currency: "BRL",
    },
    201,
  );
  const card = cardResult.card as { id: string };
  const today = todayInBrazil();
  const batchResult = await post(
    "/api/imports",
    {
      requestId: randomUUID(),
      decisions: [],
      format: "csv",
      fileName: "fatura-sintetica.csv",
      content: `data;descricao;valor\n${today};Compra sintética;-15.00`,
      target: { type: "card", id: card.id, cycle: today.slice(0, 7) },
      options: {
        hasHeader: true,
        delimiter: ";",
        dateFormat: "yyyy-mm-dd",
        decimalSeparator: ".",
        mapping: { date: 0, description: 1, amount: 2 },
      },
    },
    200,
  );
  const batch = batchResult.batch as { id: string };

  const reads = watchEntityReads(page);

  await page.goto(`${origin}/app/imports`);
  const batchLink = page.getByRole("link", {
    name: /fatura-sintetica\.csv/u,
  });
  await ui(batchLink).toBeVisible();
  await ui(page.getByText("Cartão original sintético")).toBeVisible();
  expect(reads.projection).toEqual([]);

  await batchLink.click();
  await ui(
    page.getByRole("heading", { name: "fatura-sintetica.csv" }),
  ).toBeVisible();
  await page.locator('a[href="/app/imports"]').first().click();
  await ui(batchLink).toBeVisible();
  await batchLink.click();
  await ui(
    page.getByRole("heading", { name: "fatura-sintetica.csv" }),
  ).toBeVisible();
  expect(reads.projection).toEqual([]);
  await page.locator('a[href="/app/imports"]').first().click();
  await ui(batchLink).toBeVisible();

  await page.locator('a[href="/app/cards"]').first().click();
  await ui(
    page.getByRole("link", { name: "Cartão original sintético", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Cartão original sintético", exact: true })
    .click();
  await ui(
    page.getByRole("heading", { name: "Cartão original sintético" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit card", exact: true }).click();
  await page.getByRole("button", { name: /^Name/u }).click();
  await page
    .getByLabel("Card name", { exact: true })
    .fill("Cartão revisado sintético");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await ui(page.getByText("Card saved.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await ui(
    page.getByRole("heading", { name: "Cartão revisado sintético" }),
  ).toBeVisible();

  await page.locator('a[href="/app/imports"]').first().click();
  // The card's new name reaches the list through the write's answer, not a new read.
  await ui(page.getByText(/^Cartão revisado sintético ·/u)).toBeVisible();
  expect(reads.projection).toEqual([]);
  await ui(
    page.getByRole("link", { name: /fatura-sintetica\.csv/u }),
  ).toHaveAttribute("href", `/app/imports/${batch.id}`);
});

it("starts the next file of an account from the columns chosen for the last one", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 390,
  });
  const account = await seedAccount(context);
  const open = async (day: string) => {
    await page.goto(
      `${origin}/app/imports/new?target=account&id=${account.id}`,
    );
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await page.locator('input[type="file"]').setInputFiles({
      name: `extrato-${day}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(
        `Extrato sintético\nData;Descrição;Detalhe;Valor\n${day}/10/2026;Compra;Padaria sintética ${day};-15,00\n`,
      ),
    });
    await next.click();
  };
  const description = page.getByRole("combobox", {
    name: "Description",
    exact: true,
  });
  const reused = page.getByText(
    "Columns filled in as in your last import to this account.",
  );

  await open("01");
  await ui(description).toContainText("Descrição");
  await ui(reused).toHaveCount(0);
  await description.click();
  await page.getByRole("option", { name: "Detalhe", exact: true }).click();
  await page.getByRole("button", { name: "See preview" }).click();
  await ui(page.getByText("Padaria sintética 01")).toBeVisible();
  await page.getByRole("button", { name: /^Import 1/u }).click();
  await ui(
    page.getByRole("heading", { name: "Import finished" }),
  ).toBeVisible();

  await open("02");
  await ui(reused).toBeVisible();
  await ui(description).toContainText("Detalhe");
  await page.getByRole("button", { name: "See preview" }).click();
  await ui(page.getByText("Padaria sintética 02")).toBeVisible();
});

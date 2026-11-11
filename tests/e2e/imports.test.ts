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
import { seedAccount } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";

setupBrowser();

it("reuses the import collection on return and refreshes it after a destination change", async () => {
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

  const collectionReads: string[] = [];
  let detailReads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === `/api/imports/${batch.id}/page`
    )
      detailReads += 1;
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/imports"
    )
      collectionReads.push(request.url());
  });

  await page.goto(`${origin}/app/imports`);
  const batchLink = page.getByRole("link", {
    name: /fatura-sintetica\.csv/u,
  });
  await ui(batchLink).toBeVisible();
  await ui(page.getByText("Cartão original sintético")).toBeVisible();
  expect(collectionReads).toHaveLength(1);

  await batchLink.click();
  await ui(
    page.getByRole("heading", { name: "fatura-sintetica.csv" }),
  ).toBeVisible();
  await page.locator('a[href="/app/imports"]').first().click();
  await ui(batchLink).toBeVisible();
  expect(collectionReads).toHaveLength(1);
  await batchLink.click();
  await ui(
    page.getByRole("heading", { name: "fatura-sintetica.csv" }),
  ).toBeVisible();
  expect(detailReads).toBe(1);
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
  await page
    .getByLabel("Card nickname", { exact: true })
    .fill("Cartão revisado sintético");
  await page.getByRole("button", { name: "Save card", exact: true }).click();
  await ui(
    page.getByRole("heading", { name: "Cartão revisado sintético" }),
  ).toBeVisible();

  await page.locator('a[href="/app/imports"]').first().click();
  await ui(page.getByText("Cartão revisado sintético")).toBeVisible();
  expect(collectionReads).toHaveLength(2);
  await ui(
    page.getByRole("link", { name: /fatura-sintetica\.csv/u }),
  ).toHaveAttribute("href", `/app/imports/${batch.id}`);
});

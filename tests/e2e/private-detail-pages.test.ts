import type { Page, Request } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  api,
  applyDisplay,
  e2e,
  signedIn,
  setupBrowser,
  ui,
} from "./support/harness";
import { seedAccount, seedFinancialSpace } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";

setupBrowser();

async function visitAndRevisitDetail(
  page: Page,
  parentUrl: string,
  detailUrl: string,
  requests: Map<string, number>,
  name: string,
  /** Reads of the detail's projection route: 0 once it computes from synced entities. */
  expected = 1,
) {
  const origin = e2e().origin;
  await page.goto(`${origin}${parentUrl}`);
  const documentRequests: string[] = [];
  const onRequest = (request: Request) => {
    if (request.resourceType() === "document")
      documentRequests.push(request.url());
  };
  page.on("request", onRequest);
  try {
    const detailLink = page.locator(`a[href="${detailUrl}"]`).first();
    await ui(detailLink).toBeVisible();
    const documentsAtStart = documentRequests.length;

    for (let visit = 0; visit < 2; visit += 1) {
      await detailLink.click();
      await ui(page).toHaveURL(`${origin}${detailUrl}`);
      await ui(page.locator("h1")).toBeVisible();
      await ui(page.locator("[data-page-skeleton]")).toHaveCount(0);
      expect(requests.get(name) ?? 0).toBe(expected);

      if (visit === 0) {
        const parentLink = page.locator(`a[href="${parentUrl}"]`).first();
        await ui(parentLink).toBeVisible();
        await parentLink.click();
        await ui(page).toHaveURL(`${origin}${parentUrl}`);
        await ui(detailLink).toBeVisible();
      }
    }
    expect(documentRequests).toHaveLength(documentsAtStart);
  } finally {
    page.off("request", onRequest);
  }
  expect(requests.get(name) ?? 0).toBe(expected);
}

it("detail revisits read nothing again in the same tab", async () => {
  const { context, page } = await signedIn();
  try {
    const space = await seedFinancialSpace(context);
    const pageQueries = new Map<string, number>();
    const watch = (name: string, path: string) =>
      page.route(`**${path}`, async (route) => {
        pageQueries.set(name, (pageQueries.get(name) ?? 0) + 1);
        await route.continue();
      });
    await watch("asset", `/api/investments/assets/${space.asset.id}/page`);
    await watch(
      "reconciliation",
      `/api/reconciliations/${space.reconciliation.id}/page`,
    );
    await watch("sharing", `/api/sharing/${space.shared.id}/page`);
    await watch("report", `/api/reports/versions/${space.report.id}/page`);

    await visitAndRevisitDetail(
      page,
      "/app/investments",
      `/app/investments/assets/${space.asset.id}`,
      pageQueries,
      "asset",
      0,
    );
    await visitAndRevisitDetail(
      page,
      "/app/reconciliation",
      `/app/reconciliation/${space.reconciliation.id}`,
      pageQueries,
      "reconciliation",
    );
    await visitAndRevisitDetail(
      page,
      "/app/sharing",
      `/app/sharing/${space.shared.id}`,
      pageQueries,
      "sharing",
    );
    await visitAndRevisitDetail(
      page,
      "/app/reports?tab=versions",
      `/app/reports/${space.report.id}`,
      pageQueries,
      "report",
    );
    expect([...pageQueries.entries()]).toEqual([
      ["reconciliation", 1],
      ["sharing", 1],
      ["report", 1],
    ]);
  } finally {
    await context.close();
  }
});

it("keeps the opening balance date and categories available on an empty reconciliation", async () => {
  const { context, page } = await signedIn();
  try {
    const today = todayInBrazil();
    const account = await seedAccount(context, {
      nickname: "Conta sem referência sintética",
    });
    await api(context).post(
      "/api/ledger/labels",
      {
        name: "Categoria da conciliação sintética",
        type: "category",
        icon: "home",
        parentId: null,
      },
      201,
    );
    const { reconciliation } = await api(context).post(
      "/api/reconciliations",
      {
        requestId: randomUUID(),
        accountId: account.id,
        from: today,
        to: today,
        statementBalance: "100.00",
      },
      201,
    );
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 390,
    });
    await page.goto(`${e2e().origin}/app/reconciliation/${reconciliation.id}`);
    await ui(
      page.getByRole("button", { name: "Informar saldo", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Informar saldo", exact: true })
      .click();
    const referenceDate = page.getByLabel("Data da referência", {
      exact: true,
    });
    const localizedToday = new Date(
      `${today}T12:00:00.000Z`,
    ).toLocaleDateString("pt-BR", { timeZone: "UTC" });
    await ui(referenceDate).toHaveValue(localizedToday);
    await page
      .getByLabel("Saldo nessa data (R$)", { exact: true })
      .fill("0,00");
    await page
      .getByRole("button", { name: "Salvar referência", exact: true })
      .click();
    await ui(
      page.getByRole("button", { name: "Adicionar movimentação", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Adicionar movimentação", exact: true })
      .click();
    await page.getByLabel("Categoria", { exact: true }).click();
    await ui(
      page.getByRole("option", {
        name: "Categoria da conciliação sintética",
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

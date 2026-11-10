import { describe, expect, it } from "vitest";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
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
import { seedAccount, seedEntry } from "./support/seed";

setupBrowser();

/** All provider replies come from the loopback Polp server, with synthetic identifiers and values. */
async function consent(context: BrowserContext, products = ["accounts"]) {
  const response = await context.request.get(
    `${e2e().origin}/api/open-finance`,
  );
  expect(response.ok()).toBe(true);
  const available = await response.json();
  const institution = available.institutions.find(
    (item: { name: string }) =>
      item.name === "Instituição Sintética Open Finance",
  );
  expect(institution).toBeDefined();
  return api(context).post("/api/open-finance", {
    institutionId: institution.id,
    products,
    cpf: "12345678909",
    acceptedTerms: true,
  });
}
async function accounts(context: BrowserContext) {
  const response = await context.request.get(`${e2e().origin}/api/accounts`);
  expect(response.ok()).toBe(true);
  return (await response.json()).accounts as { id: string; nickname: string }[];
}
async function screenshot(page: Page, name: string) {
  const directory = resolve("test-results/e2e/open-finance");
  await mkdir(directory, { recursive: true });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await expectNoOverflow(page, `open-finance ${name}`);
  await page.screenshot({
    path: resolve(directory, `${name}.png`),
    fullPage: true,
  });
}
async function destination(page: Page, name: string, option: string) {
  await page
    .getByRole("combobox", { name: `Destination for ${name}`, exact: true })
    .click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function preview(page: Page, id: string, fromCollection = false) {
  if (fromCollection)
    await page
      .locator(`a[href="/app/connections?consent=${encodeURIComponent(id)}"]`)
      .click();
  else
    await page.goto(
      `${e2e().origin}/app/connections?consent=${encodeURIComponent(id)}`,
    );
  await page
    .getByRole("button", { name: "Request preview", exact: true })
    .click();
  await ui(
    page.getByRole("heading", { name: "Initial import preview" }),
  ).toBeVisible();
}
async function openModule(page: Page, href: string) {
  const desktopLink = page.locator(`aside nav a[href="${href}"]`);
  if (await desktopLink.isVisible()) {
    await desktopLink.click();
    return;
  }
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page.locator(`dialog[open] a[href="${href}"]`).click();
}

describe("Open Finance consent, preview and subsequent updates", () => {
  it("requires explicit authorization and shows the available categories without an environment selector", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    await page.goto(`${e2e().origin}/app/connections`);
    await page
      .getByRole("combobox", { name: "Source institution", exact: true })
      .click();
    await page
      .getByRole("option", {
        name: "Instituição Sintética Open Finance",
        exact: true,
      })
      .click();
    await page
      .getByRole("textbox", { name: "Synthetic CPF", exact: true })
      .fill("12345678909");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await ui(page.getByText(/Consent created\./u)).toHaveCount(0);
    await page
      .getByRole("checkbox", {
        name: "I have read the terms and privacy information and authorize the selected categories.",
        exact: true,
      })
      .check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await ui(page.getByText(/Consent created\./u)).toBeVisible();
    await ui(page.locator('input[name="cpf"]')).toHaveValue("");
    await ui(page.getByText(/fictitious data only/u)).toBeVisible();
    await ui(
      page.getByRole("combobox", {
        name: /environment|mode|sandbox|production/iu,
      }),
    ).toHaveCount(0);
    expect(await accounts(context)).toHaveLength(0);
    await expectAccessible(page, "open-finance consent desktop");
    await screenshot(page, "desktop-light");
  });

  it("previews and cancels without creating financial records, while keeping consent explicitly", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 390,
    });
    const created = await consent(context);
    await preview(page, created.id);
    await ui(
      page.getByText(/No financial record will be created/u),
    ).toBeVisible();
    await ui(page.getByText(/^Last local query:/u)).not.toContainText(
      "date not provided",
    );
    await ui(
      page.getByRole("button", { name: "Confirm import", exact: true }),
    ).toBeDisabled();
    expect(await accounts(context)).toHaveLength(0);
    await screenshot(page, "mobile-dark-preview");
    await page
      .getByRole("button", {
        name: "Cancel preview and keep consent",
        exact: true,
      })
      .click();
    await ui(page.getByText(/Preview canceled\./u)).toBeVisible();
    expect(await accounts(context)).toHaveLength(0);
    await page.reload();
    await ui(
      page.getByRole("button", { name: "Request preview", exact: true }),
    ).toBeVisible();
    await expectAccessible(page, "open-finance consent mobile");
  });

  it("associates an existing account and invalidates cached modules after confirmation and sync", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 768,
    });
    const account = await seedAccount(context, {
      nickname:
        "Conta sintética de despesas e reservas para objetivos futuros — ".padEnd(
          80,
          "L",
        ),
    });
    const created = await consent(context);
    const reads = { accounts: 0, balances: 0, ledger: 0 };
    await page.route("**/api/accounts**", async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (request.method() === "GET" && pathname === "/api/accounts")
        reads.accounts += 1;
      if (request.method() === "GET" && pathname === "/api/accounts/balances")
        reads.balances += 1;
      await route.continue();
    });
    await page.route("**/api/ledger/entries**", async (route) => {
      if (route.request().method() === "GET") reads.ledger += 1;
      await route.continue();
    });
    await page.goto(`${origin}/app/accounts`);
    await ui(
      page.getByRole("link", { name: account.nickname, exact: true }),
    ).toBeVisible();
    await openModule(page, "/app/transactions");
    await ui(page.getByRole("heading", { name: "Transactions" })).toBeVisible();
    await expect.poll(() => reads.ledger).toBe(1);
    await openModule(page, "/app/connections");
    await ui(
      page.locator(
        `a[href="/app/connections?consent=${encodeURIComponent(created.id)}"]`,
      ),
    ).toBeVisible();
    await preview(page, created.id, true);
    await destination(page, "CONTA_DEPOSITO_A_VISTA", account.nickname);
    const resource = page.getByRole("region", {
      name: "CONTA_DEPOSITO_A_VISTA",
      exact: true,
    });
    await ui(
      resource.getByText("New", { exact: true }).locator("..").locator("dd"),
    ).toHaveText("1");
    await ui(
      resource
        .getByText("Associations", { exact: true })
        .locator("..")
        .locator("dd"),
    ).toHaveText("1");
    expect(await accounts(context)).toHaveLength(1);
    await screenshot(page, "tablet-light-preview");
    await page
      .getByRole("button", { name: "Confirm import", exact: true })
      .click();
    await ui(
      page.getByRole("region", { name: "Synchronization result", exact: true }),
    ).toBeVisible();
    const first = await accounts(context);
    expect(first).toHaveLength(1);
    expect(first[0]!.nickname).toBe(account.nickname);

    await openModule(page, "/app/accounts");
    await ui(
      page.getByRole("link", { name: account.nickname, exact: true }),
    ).toBeVisible();
    await expect.poll(() => reads.accounts).toBe(2);
    await expect.poll(() => reads.balances).toBe(2);
    await openModule(page, "/app/transactions");
    await ui(
      page.getByRole("link", {
        name: "Compra sintética Open Finance",
        exact: false,
      }),
    ).toBeVisible();
    await expect.poll(() => reads.ledger).toBe(2);

    await openModule(page, "/app/connections");
    await ui(
      page.locator(
        `a[href="/app/connections?consent=${encodeURIComponent(created.id)}"]`,
      ),
    ).toBeVisible();
    await page
      .locator(
        `a[href="/app/connections?consent=${encodeURIComponent(created.id)}"]`,
      )
      .click();
    await page.getByRole("button", { name: "Sync data", exact: true }).click();
    await ui(
      page.getByRole("button", { name: "Sync data", exact: true }),
    ).toBeEnabled();
    expect(await accounts(context)).toEqual(first);
    await openModule(page, "/app/accounts");
    await ui(
      page.getByRole("link", { name: account.nickname, exact: true }),
    ).toBeVisible();
    await expect.poll(() => reads.accounts).toBe(3);
    await expect.poll(() => reads.balances).toBe(3);
    await openModule(page, "/app/transactions");
    await expect.poll(() => reads.ledger).toBe(3);
    await ui(
      page.getByRole("link", {
        name: "Compra sintética Open Finance",
        exact: false,
      }),
    ).toBeVisible();
  });

  it("creates the selected account and shows a persistent synchronization result", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 1440,
    });
    const created = await consent(context);
    await preview(page, created.id);
    await destination(page, "CONTA_DEPOSITO_A_VISTA", "Create a local record");
    await page
      .getByRole("button", { name: "Confirm import", exact: true })
      .click();
    const summary = page.getByRole("region", {
      name: "Synchronization result",
      exact: true,
    });
    await ui(summary).toBeVisible();
    expect(await accounts(context)).toHaveLength(1);
    await ui(summary.getByText("Created", { exact: true })).toBeVisible();
    await page.reload();
    await ui(summary).toBeVisible();
  });

  it("revokes with confirmation and keeps imported history", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 390,
    });
    const created = await consent(context);
    const { resources, revision } = await api(context).post(
      `/api/open-finance/${created.id}/preview`,
      {},
    );
    const resource = resources.find(
      (item: { kind: string }) => item.kind === "account",
    );
    await api(context).post(`/api/open-finance/${created.id}/confirm`, {
      revision,
      selections: [
        { externalId: resource.externalId, localId: null, create: true },
      ],
    });
    const before = await accounts(context);
    await page.goto(
      `${e2e().origin}/app/connections?consent=${encodeURIComponent(created.id)}`,
    );
    await page
      .getByRole("button", { name: "Revoke consent", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Revoke consent",
      exact: true,
    });
    await ui(dialog.getByText(/Revocation stops data sharing/u)).toBeVisible();
    await dialog
      .getByRole("button", { name: "Confirm revocation", exact: true })
      .click();
    await ui(
      page.getByText(/Revocation confirmed by the provider/u),
    ).toBeVisible();
    expect(await accounts(context)).toEqual(before);
    await ui(
      page.getByRole("button", { name: "Sync data", exact: true }),
    ).toBeDisabled();
  });
  it("requires explicit statement terms before creating a connected card", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 768,
    });
    const created = await consent(context, ["cards"]);
    await preview(page, created.id);
    await destination(page, "Cartão Sintético", "Create a local record");
    const confirm = page.getByRole("button", {
      name: "Confirm import",
      exact: true,
    });
    await ui(confirm).toBeDisabled();
    await page
      .getByRole("spinbutton", { name: "Closing day", exact: true })
      .fill("15");
    await ui(confirm).toBeDisabled();
    await page
      .getByRole("spinbutton", { name: "Due day", exact: true })
      .fill("22");
    await confirm.click();
    await ui(
      page.getByRole("region", { name: "Synchronization result", exact: true }),
    ).toBeVisible();
    const response = await context.request.get(`${e2e().origin}/api/cards`);
    expect(response.ok()).toBe(true);
    const { cards } = await response.json();
    expect(cards).toHaveLength(1);
    expect(cards[0].closingDay).toBe(15);
    expect(cards[0].dueDay).toBe(22);
    await screenshot(page, "tablet-dark-card-result");
    await expectAccessible(page, "open-finance connected card");
  });
  it.each(["create", "associate"] as const)(
    "imports investment positions and movements with %s and keeps repeated syncs idempotent",
    async (selection) => {
      const { context, page } = await signedIn();
      await applyDisplay(context, page, {
        locale: "en",
        theme: "light",
        width: 768,
      });
      const broker =
        selection === "associate"
          ? await seedAccount(context, {
              nickname: "Corretora sintética já cadastrada",
              type: "investment",
            })
          : null;
      const created = await consent(context, ["investments"]);
      await preview(page, created.id);
      const resource = page.getByRole("region", {
        name: "Fundo Sintético Open Finance",
        exact: true,
      });
      await ui(
        resource.getByText("Expected records", { exact: true }),
      ).toBeVisible();
      await ui(resource.getByText(/^Source balance as of:/u)).toHaveText(
        "Source balance as of: Nov 1, 2026",
      );
      await destination(
        page,
        "Fundo Sintético Open Finance",
        broker?.nickname ?? "Create a local record",
      );
      await screenshot(page, `tablet-investment-${selection}-preview`);
      await page
        .getByRole("button", { name: "Confirm import", exact: true })
        .click();
      await ui(
        page.getByRole("region", {
          name: "Synchronization result",
          exact: true,
        }),
      ).toBeVisible();
      const localAccounts = await accounts(context);
      expect(localAccounts).toHaveLength(1);
      if (broker) expect(localAccounts[0]!.id).toBe(broker.id);
      async function investmentSnapshot() {
        const portfolioResponse = await context.request.get(
          `${e2e().origin}/api/investments/portfolio?date=2026-11-07`,
        );
        const operationsResponse = await context.request.get(
          `${e2e().origin}/api/investments/operations`,
        );
        expect(portfolioResponse.ok()).toBe(true);
        expect(operationsResponse.ok()).toBe(true);
        return {
          portfolio: await portfolioResponse.json(),
          operations: (await operationsResponse.json()).operations,
        };
      }
      const first = await investmentSnapshot();
      expect(first.portfolio.assets).toHaveLength(1);
      expect(first.portfolio.holdings).toHaveLength(1);
      expect(first.portfolio.holdings[0].quantity).toBe("10.12345678");
      expect(first.portfolio.holdings[0].accounts[0].accountId).toBe(
        localAccounts[0]!.id,
      );
      expect(first.operations).toHaveLength(1);
      await page
        .getByRole("button", { name: "Sync data", exact: true })
        .click();
      await ui(
        page.getByRole("button", { name: "Sync data", exact: true }),
      ).toBeEnabled();
      const repeated = await investmentSnapshot();
      expect(repeated.operations).toEqual(first.operations);
      expect(repeated.portfolio.holdings[0].quantity).toBe("10.12345678");
      expect(repeated.portfolio.assets).toHaveLength(1);
      expect(await accounts(context)).toEqual(localAccounts);
      await expectAccessible(page, `open-finance investment ${selection}`);
    },
  );

  it("shows a real duplicate candidate in the preview and routes it to review without duplicating the local entry", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 768,
    });
    const account = await seedAccount(context, {
      nickname: "Conta sintética com importação anterior",
    });
    const local = await seedEntry(context, account.id, {
      date: "2026-11-01",
      amount: "42.10",
      description: "Compra sintética Open Finance",
    });
    const created = await consent(context);
    await preview(page, created.id);
    const issues = page.getByRole("region", {
      name: "Items to review",
      exact: true,
    });
    await ui(
      issues.getByText("Compra sintética Open Finance", { exact: true }),
    ).toBeVisible();
    await ui(
      issues.getByText(
        "Possible duplicate of a local record; association or review is needed.",
        { exact: true },
      ),
    ).toBeVisible();
    await destination(page, "CONTA_DEPOSITO_A_VISTA", account.nickname);
    await screenshot(page, "tablet-duplicate-preview");
    await page
      .getByRole("button", { name: "Confirm import", exact: true })
      .click();
    const summary = page.getByRole("region", {
      name: "Synchronization result",
      exact: true,
    });
    await ui(summary).toBeVisible();
    await ui(
      summary
        .getByText("Needs review", { exact: true })
        .locator("..")
        .locator("dd"),
    ).toHaveText("1");
    const response = await context.request.get(
      `${e2e().origin}/api/ledger/entries?from=2026-11-01&to=2026-11-30`,
    );
    expect(response.ok()).toBe(true);
    const { entries } = await response.json();
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe(local.id);
    expect(entries[0].description).toBe("Compra sintética Open Finance");
    await expectAccessible(page, "open-finance duplicate review");
  });
});

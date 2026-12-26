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
import { watchEntityReads } from "./support/entity-reads";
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
/** Says that what came from the bank is a record kept by hand. */
async function join(page: Page, name: string, option: string) {
  await page
    .getByRole("listitem", { name, exact: true })
    .getByRole("combobox", { name: "Already in Vintilha?", exact: true })
    .click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function open(page: Page, id: string, fromCollection = false) {
  if (fromCollection)
    await page
      .locator(`a[href="/app/connections?consent=${encodeURIComponent(id)}"]`)
      .click();
  else
    await page.goto(
      `${e2e().origin}/app/connections?consent=${encodeURIComponent(id)}`,
    );
  await importAll(page).click();
}
/** The connection's own button, or the one below the questions when they are on the screen. */
const importAll = (page: Page) =>
  page.getByRole("button", { name: "Import everything", exact: true }).last();
async function questions(page: Page) {
  await ui(
    page.getByRole("heading", { name: "Just confirm this" }),
  ).toBeVisible();
}
async function openModule(page: Page, href: string) {
  const desktopLink = page.locator(`aside nav a[href="${href}"]`);
  if (await desktopLink.isVisible()) {
    await desktopLink.click();
    return;
  }
  await page
    .getByRole("button", { name: "More: Open navigation", exact: true })
    .click();
  await page.locator(`dialog[open] a[href="${href}"]`).click();
}

describe("Open Finance consent, preview and subsequent updates", () => {
  it("requires explicit authorization, then brings in everything the bank has without another question", async () => {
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
      .getByRole("textbox", { name: "Test CPF", exact: true })
      .fill("12345678909");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    expect(await accounts(context)).toHaveLength(0);
    await page
      .getByRole("checkbox", {
        name: "I have read the terms and privacy information and authorize the selected categories.",
        exact: true,
      })
      .check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    // The sandbox reports no closing day for its card: the only thing left to ask.
    await questions(page);
    await ui(page.getByRole("combobox", { name: /Already/u })).toHaveCount(0);
    await screenshot(page, "desktop-light-questions");
    await page
      .getByRole("spinbutton", { name: "Closing day", exact: true })
      .fill("15");
    await page
      .getByRole("spinbutton", { name: "Due day", exact: true })
      .fill("22");
    await importAll(page).click();
    await ui(page.getByText(/^Done\./u)).toBeVisible();
    await ui(page.locator('input[name="cpf"]')).toHaveValue("");
    await ui(page.getByText(/banks and data are fictitious/u)).toBeVisible();
    await ui(
      page.getByRole("combobox", {
        name: /environment|mode|sandbox|production/iu,
      }),
    ).toHaveCount(0);
    // One checking account and one for all the investments.
    expect(await accounts(context)).toHaveLength(2);
    await expectAccessible(page, "open-finance consent desktop");
    await screenshot(page, "desktop-light");
  });

  it("leaves the question for later without creating financial records", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 390,
    });
    await seedAccount(context, { nickname: "Conta sintética manual" });
    const created = await consent(context);
    await open(page, created.id);
    await questions(page);
    await ui(page.getByText(/^Last checked:/u)).not.toContainText(
      "date not provided",
    );
    expect(await accounts(context)).toHaveLength(1);
    await screenshot(page, "mobile-dark-preview");
    await page
      .getByRole("button", {
        name: "Not now",
        exact: true,
      })
      .click();
    await ui(page.getByText(/Nothing was imported\./u)).toBeVisible();
    expect(await accounts(context)).toHaveLength(1);
    await page.reload();
    await ui(importAll(page)).toBeVisible();
    await expectAccessible(page, "open-finance consent mobile");
  });

  it("associates an existing account and shows confirmed and synced data in other modules", async () => {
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
    const reads = watchEntityReads(page);
    await page.goto(`${origin}/app/accounts`);
    await ui(
      page.getByRole("link", { name: account.nickname, exact: true }),
    ).toBeVisible();
    await openModule(page, "/app/transactions");
    await ui(page.getByRole("heading", { name: "Transactions" })).toBeVisible();
    await openModule(page, "/app/connections");
    await ui(
      page.locator(
        `a[href="/app/connections?consent=${encodeURIComponent(created.id)}"]`,
      ),
    ).toBeVisible();
    await open(page, created.id, true);
    await questions(page);
    await join(page, "CONTA_DEPOSITO_A_VISTA", account.nickname);
    expect(await accounts(context)).toHaveLength(1);
    await screenshot(page, "tablet-light-preview");
    await importAll(page).click();
    await ui(
      page.getByRole("region", { name: "Import result", exact: true }),
    ).toBeVisible();
    const first = await accounts(context);
    expect(first).toHaveLength(1);
    expect(first[0]!.nickname).toBe(account.nickname);

    await openModule(page, "/app/accounts");
    await ui(
      page.getByRole("link", { name: account.nickname, exact: true }),
    ).toBeVisible();
    // The page opens on the current month; the purchase may be older.
    await page.goto(`${e2e().origin}/app/transactions?period=all`);
    await ui(
      page.getByRole("link", {
        name: "Compra sintética Open Finance",
        exact: false,
      }),
    ).toBeVisible();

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
    await page.goto(`${e2e().origin}/app/transactions?period=all`);
    await ui(
      page.getByRole("link", {
        name: "Compra sintética Open Finance",
        exact: false,
      }),
    ).toBeVisible();
    // Confirmation and sync reach the screens through the synced entities, not projection reads.
    expect(reads.projection).toEqual([]);
  });

  it("creates the account in one click and shows a persistent synchronization result", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 1440,
    });
    const created = await consent(context);
    await open(page, created.id);
    const summary = page.getByRole("region", {
      name: "Import result",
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
  it("asks for the statement days the bank did not send", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 768,
    });
    const created = await consent(context, ["cards"]);
    await open(page, created.id);
    await questions(page);
    const confirm = importAll(page);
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
      page.getByRole("region", { name: "Import result", exact: true }),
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
      await open(page, created.id);
      if (broker) {
        await questions(page);
        await join(page, "1 investment", broker.nickname);
        await screenshot(page, "tablet-investment-associate-preview");
        await importAll(page).click();
      }
      await ui(
        page.getByRole("region", {
          name: "Import result",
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
    await open(page, created.id);
    await questions(page);
    const issues = page.getByRole("region", {
      name: "Items to review",
      exact: true,
    });
    await ui(
      issues.getByText("Compra sintética Open Finance", { exact: true }),
    ).toBeVisible();
    await ui(
      issues.getByText("Looks like something you already have; check it.", {
        exact: true,
      }),
    ).toBeVisible();
    await join(page, "CONTA_DEPOSITO_A_VISTA", account.nickname);
    await screenshot(page, "tablet-duplicate-preview");
    await importAll(page).click();
    const summary = page.getByRole("region", {
      name: "Import result",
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

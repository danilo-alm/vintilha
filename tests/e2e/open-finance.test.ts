import { describe, expect, it } from "vitest";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import {
  api,
  applyDisplay,
  displayName,
  displays,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  setupBrowser,
  ui,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";
import {
  syntheticItem,
  syntheticKeys,
  unknownItem,
} from "./support/fake-pluggy";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";

setupBrowser();

type Products = Parameters<typeof syntheticItem>[0];
const saveKeys = (context: BrowserContext, keys = syntheticKeys) =>
  api(context).put("/api/open-finance/keys", keys);
/** All provider replies come from the loopback Pluggy, with synthetic identifiers and values. */
async function link(
  context: BrowserContext,
  products: Products = ["accounts"],
): Promise<{ id: string }> {
  expect(await saveKeys(context)).toMatchObject({ outcome: "saved" });
  const linked = await api(context).post("/api/open-finance", {
    bank: { institutionId: "nubank" },
    itemId: syntheticItem(products),
  });
  expect(linked.outcome).toBe("linked");
  return linked;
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
const linkTo = (id: string) =>
  `/app/connections?consent=${encodeURIComponent(id)}`;
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
/** Opens the page of the bank and starts bringing its data in. */
async function open(page: Page, id: string, fromCollection = false) {
  if (fromCollection) await page.locator(`a[href="${linkTo(id)}"]`).click();
  else await page.goto(`${e2e().origin}${linkTo(id)}`);
  // The card in the list has the same action: this is the one on the bank's own page.
  await ui(
    page.getByRole("region", { name: "Status", exact: true }),
  ).toBeVisible();
  await button(page, "Bring everything").click();
}
async function finish(page: Page) {
  await ui(heading(page, "Bank added")).toBeVisible();
  await button(page, "Done").click();
  await ui(page.getByRole("dialog")).toHaveCount(0);
}
/** The answer comes in a passing message, and the button works again. */
async function update(page: Page) {
  await button(page, "Update now").click();
  await ui(page.getByText(/^Updated\./u)).toBeVisible();
  await ui(button(page, "Update now")).toBeEnabled();
}
async function cardDays(page: Page) {
  await ui(heading(page, "What are the card's days?")).toBeVisible();
  await ui(button(page, "Bring everything").last()).toBeDisabled();
  await button(page, "Day 15").click();
  await button(page, "Day 22").click();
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

describe("banks from Pluggy: keys, identifiers, preview and subsequent updates", () => {
  it("goes from nothing to the first bank: keys, identifier and everything the bank has", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    await page.goto(`${e2e().origin}/app/connections`);
    const clientId = page.getByLabel("Client ID", { exact: true });
    const secret = page.getByLabel("Client Secret", { exact: true });
    await ui(button(page, "Save keys")).toBeDisabled();
    await expectAccessible(page, "open-finance setup");
    await screenshot(page, "desktop-light-setup");
    await clientId.fill(syntheticKeys.clientId);
    await secret.fill("synthetic-wrong-secret");
    await button(page, "Save keys").click();
    await ui(page.getByText(/did not accept these keys/u)).toBeVisible();
    await screenshot(page, "desktop-light-refused");
    await secret.fill(syntheticKeys.clientSecret);
    await button(page, "Save keys").click();
    await ui(page.getByText("Client ID ends in 3f2a.")).toBeVisible();
    // The secret never comes back to the browser.
    const view = await context.request.get(`${e2e().origin}/api/open-finance`);
    expect(await view.text()).not.toContain(syntheticKeys.clientSecret);
    await screenshot(page, "desktop-light-banks");

    await button(page, "Nubank").click();
    await ui(heading(page, "Paste the bank's ID")).toBeVisible();
    const item = page.getByLabel("Bank ID on Pluggy", { exact: true });
    await item.fill("c3a8e2d4-61b7");
    await button(page, "Bring data").click();
    await ui(page.getByText(/This ID is incomplete/u)).toBeVisible();
    await item.fill(unknownItem);
    await button(page, "Bring data").click();
    await ui(page.getByText(/Pluggy did not find this ID/u)).toBeVisible();
    expect(await accounts(context)).toHaveLength(0);
    await expectAccessible(page, "open-finance identifier");
    await screenshot(page, "desktop-light-id");
    await item.fill(`ID: ${syntheticItem()} `);
    await button(page, "Bring data").click();
    // The bank reports no closing day for its card: the only thing left to ask.
    await cardDays(page);
    await screenshot(page, "desktop-light-questions");
    await button(page, "Bring everything").last().click();
    await ui(heading(page, "Bank added")).toBeVisible();
    await expectAccessible(page, "open-finance arrival");
    await screenshot(page, "desktop-light-arrival");
    await button(page, "Add another").click();
    await ui(heading(page, "Which bank?")).toBeVisible();
    // The one that just came is not offered again.
    await ui(
      page.getByRole("dialog").getByRole("button", { name: "Nubank" }),
    ).toHaveCount(0);
    await button(page, "Close").click();
    await ui(
      page.getByRole("region", { name: "Banks up to date", exact: true }),
    ).toContainText("1 of 1");
    await ui(page.getByText(/only Pluggy's test banks/u)).toBeVisible();
    // One checking account and one for all the investments.
    expect(await accounts(context)).toHaveLength(2);
    await expectAccessible(page, "open-finance bank desktop");
    await screenshot(page, "desktop-light");
  });

  it("stops reading without the keys, keeps what came and goes on with another pair", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 390,
    });
    const { id } = await link(context);
    const { revision, resources } = await api(context).post(
      `/api/open-finance/${id}/preview`,
      {},
    );
    await api(context).post(`/api/open-finance/${id}/confirm`, {
      revision,
      selections: [
        { externalId: resources[0].externalId, localId: null, create: true },
      ],
    });
    const before = await accounts(context);
    await page.goto(`${e2e().origin}/app/connections`);
    await button(page, "Chaves do Pluggy").click();
    await ui(heading(page, "Suas chaves estão funcionando")).toBeVisible();
    await screenshot(page, "mobile-light-keys");
    await button(page, "Remover").click();
    await screenshot(page, "mobile-light-keys-remove");
    await button(page, "Remover chaves").click();
    await ui(page.getByText("Faltam suas chaves do Pluggy")).toBeVisible();
    await ui(page.getByRole("dialog")).toHaveCount(0);
    await ui(button(page, "Adicionar banco")).toHaveCount(0);
    await screenshot(page, "mobile-light-without-keys");
    expect(await accounts(context)).toEqual(before);
    await button(page, "Colar chaves").click();
    await page
      .getByLabel("Client ID", { exact: true })
      .fill(syntheticKeys.clientId);
    await page
      .getByLabel("Client Secret", { exact: true })
      .fill(syntheticKeys.clientSecret);
    await screenshot(page, "mobile-light-keys-change");
    await button(page, "Salvar chaves").click();
    await ui(button(page, "Adicionar banco")).toBeVisible();
    await ui(page.getByText("Faltam suas chaves do Pluggy")).toHaveCount(0);
  });

  it("leaves the question for later without creating financial records", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 390,
    });
    await seedAccount(context, { nickname: "Conta sintética manual" });
    const created = await link(context);
    await open(page, created.id);
    await ui(heading(page, "Is this account already here?")).toBeVisible();
    expect(await accounts(context)).toHaveLength(1);
    await screenshot(page, "mobile-dark-preview");
    await button(page, "Close").click();
    await ui(page.getByRole("dialog")).toHaveCount(0);
    expect(await accounts(context)).toHaveLength(1);
    await page.reload();
    await ui(button(page, "Bring everything")).toBeVisible();
    await expectAccessible(page, "open-finance bank mobile");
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
    const created = await link(context);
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
    await ui(heading(page, "Is this account already here?")).toBeVisible();
    expect(await accounts(context)).toHaveLength(1);
    await screenshot(page, "tablet-light-preview");
    await button(page, new RegExp(`^Yes: ${account.nickname}`, "u")).click();
    await finish(page);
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
    await update(page);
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

  it("creates the account in one click and links the bank to it", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 1440,
    });
    const created = await link(context);
    await open(page, created.id);
    await finish(page);
    const [account] = await accounts(context);
    await page.reload();
    await ui(
      page.getByRole("region", { name: "Data until", exact: true }),
    ).toContainText("today,");
    await ui(
      page.locator(`main a[href="/app/accounts/${account!.id}"]`),
    ).toBeVisible();
    await screenshot(page, "desktop-dark-bank");
    await expectAccessible(page, "open-finance bank");
  });

  it("revokes with confirmation and keeps imported history", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 390,
    });
    const created = await link(context);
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
    await button(page, "Disconnect").click();
    const dialog = page.getByRole("dialog", {
      name: "Disconnect",
      exact: true,
    });
    await ui(dialog.getByText(/What already came stays here/u)).toBeVisible();
    await dialog.getByRole("button", { name: "Disconnect" }).click();
    await ui(button(page, "Connect again")).toBeVisible();
    expect(await accounts(context)).toEqual(before);
    await ui(button(page, "Update now")).toHaveCount(0);
  });
  it("asks for the statement days the bank did not send", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "dark",
      width: 768,
    });
    const created = await link(context, ["cards"]);
    await open(page, created.id);
    await cardDays(page);
    await button(page, "Bring everything").last().click();
    await finish(page);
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
      const created = await link(context, ["investments"]);
      await open(page, created.id);
      if (broker) {
        await screenshot(page, "tablet-investment-associate-preview");
        await button(page, new RegExp(`^Yes: ${broker.nickname}`, "u")).click();
      }
      await finish(page);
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
      await update(page);
      const repeated = await investmentSnapshot();
      expect(repeated.operations).toEqual(first.operations);
      expect(repeated.portfolio.holdings[0].quantity).toBe("10.12345678");
      expect(repeated.portfolio.assets).toHaveLength(1);
      expect(await accounts(context)).toEqual(localAccounts);
      await expectAccessible(page, `open-finance investment ${selection}`);
    },
  );

  it("shows a real duplicate candidate and leaves it out without duplicating the local entry", async () => {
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
    const created = await link(context);
    await open(page, created.id);
    await button(page, new RegExp(`^Yes: ${account.nickname}`, "u")).click();
    await button(page, "See 1 left out").click();
    await ui(heading(page, "What was left out")).toBeVisible();
    await ui(
      page.getByText("Compra sintética Open Finance", { exact: true }),
    ).toBeVisible();
    await ui(
      page.getByText(/Looks like something you already have; check it/u),
    ).toBeVisible();
    await screenshot(page, "tablet-duplicate-preview");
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

  it("keeps every state of a bank readable on every screen, with long names", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context, {
      nickname: "Conta sintética",
    });
    await seedBalance(context, account.id, "9871234.56");
    const day = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString();
    const reading = { entries: 3, review: 0, failed: 0 };
    const bank = {
      itemHint: "9b41",
      catalogId: null,
      status: "authorised",
      partial: false,
      awaitingResources: false,
      acceptedAt: day(200),
      confirmedAt: day(200),
      lastConsultedAt: day(0),
      nextSyncAt: null,
      lastResult: null,
      since: day(250).slice(0, 10),
      links: [
        { kind: "account", localId: account.id, count: 1 },
        { kind: "card", localId: "card", count: 1 },
      ],
      readings: [
        { ...reading, at: day(0) },
        { ...reading, at: day(1), entries: 0, review: 2 },
        { ...reading, at: day(2), failed: 1 },
      ],
    };
    const long =
      "Cooperativa Sintética de Crédito e Investimento do Vale do Rio Muito Extenso";
    const connections = [
      { ...bank, id: "itau", institutionName: "Itaú", catalogId: "itau" },
      {
        ...bank,
        id: "nubank",
        institutionName: "Nubank",
        catalogId: "nubank",
      },
      {
        ...bank,
        id: "stopped",
        institutionName: "Inter",
        catalogId: "inter",
        status: "expired",
        lastConsultedAt: day(38),
        readings: [
          { ...reading, at: day(37), entries: 0, failed: 1 },
          { ...reading, at: day(38) },
        ],
      },
      { ...bank, id: "long", institutionName: long, partial: true },
      {
        ...bank,
        id: "pending",
        institutionName: "Banco Sintético",
        status: "pending",
        confirmedAt: null,
        lastConsultedAt: null,
        links: [],
        readings: [],
      },
      {
        ...bank,
        id: "gone",
        institutionName: "Banco Antigo",
        status: "revoked",
      },
    ];
    await context.route("**/api/open-finance", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const response = await route.fetch();
      await route.fulfill({
        json: {
          ...(await response.json()),
          keys: { hint: "3f2a", refusedAt: null },
          testOnly: false,
          connections,
        },
      });
    });
    for (const display of [
      ...displays,
      { locale: "pt-BR", theme: "light", width: 320 } as const,
      { locale: "pt-BR", theme: "light", width: 1440 } as const,
    ]) {
      await applyDisplay(context, page, display);
      const label = displayName(display).replaceAll(" ", "-");
      await page.goto(`${e2e().origin}/app/connections`);
      await ui(page.getByRole("link", { name: long })).toBeVisible();
      await screenshot(page, `list-${label}`);
      await expectAccessible(page, `connections ${label}`);
      for (const id of ["itau", "stopped"]) {
        await page.goto(`${e2e().origin}${linkTo(id)}`);
        await ui(
          page.locator(`main a[href="/app/accounts/${account.id}"]`),
        ).toBeVisible();
        await screenshot(page, `${id}-${label}`);
        await expectAccessible(page, `${id} ${label}`);
      }
    }
  });
});

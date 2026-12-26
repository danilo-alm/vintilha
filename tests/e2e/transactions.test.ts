import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  signedInContext,
  ui,
  setupBrowser,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";
import { syncCollections } from "@/modules/sync/contracts/collections";

setupBrowser();

const english = { locale: "en", theme: "light", width: 1440 } as const;

it("keeps the movement cards in place while filters and institution menu open", async () => {
  const { context, page } = await signedIn();
  const account = await seedAccount(context);
  await seedEntry(context, account.id);
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1285,
  });
  await page.goto(`${e2e().origin}/app/transactions`);

  // The open select makes the background inert; keep measuring its layout through the DOM.
  const summary = page.locator('section[aria-label="Transactions summary"]');
  await ui(summary).toBeVisible();

  const captureFrames = (count: number) =>
    summary.evaluate(async (region, frameCount) => {
      const header = document.querySelector("header");
      const main = document.querySelector("#main");
      const card = region.querySelector("[data-anchor]");
      if (!header || !main || !card)
        throw new Error("Transaction summary layout was not rendered");

      const measure = () => {
        const box = (element: Element) => {
          const { x, width } = element.getBoundingClientRect();
          return { x, width };
        };
        return {
          header: box(header),
          main: box(main),
          card: box(card),
          columns: getComputedStyle(card)
            .gridTemplateColumns.trim()
            .split(/\s+/u).length,
        };
      };

      const frames = [measure()];
      for (let frame = 0; frame < frameCount; frame++) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
        frames.push(measure());
      }
      return frames;
    }, count);

  const reference = (await captureFrames(0))[0]!;
  const expectStable = (frames: Awaited<ReturnType<typeof captureFrames>>) => {
    for (const frame of frames) {
      expect(frame.columns).toBe(reference.columns);
      for (const area of ["header", "main", "card"] as const) {
        expect(frame[area].x).toBeCloseTo(reference[area].x, 0);
        expect(frame[area].width).toBeCloseTo(reference[area].width, 0);
      }
    }
  };

  await page.getByRole("button", { name: "More filters" }).click();
  await ui(page.locator("#ledger-filters")).toBeVisible();
  expectStable(await captureFrames(24));

  await page.getByRole("combobox", { name: "Institution" }).click();
  await ui(page.getByRole("listbox")).toBeVisible();
  expectStable(await captureFrames(24));
});

describe("creating from a filtered list", () => {
  it("saves in a dialog and stays on the same filtered list, without edit buttons", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await applyDisplay(context, page, english);
    const filtered = `${e2e().origin}/app/transactions?accountId=${account.id}`;
    await page.goto(filtered);
    await page
      .getByRole("button", { name: "New transaction", exact: true })
      .click();
    await page.getByLabel("Amount", { exact: true }).fill("25,50");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Movimento modal sintético");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save transaction", exact: true })
      .click();
    await ui(page.getByRole("dialog")).toHaveCount(0);
    await ui(page).toHaveURL(filtered);
    await ui(
      page.getByRole("button", { name: "Edit", exact: true }),
    ).toHaveCount(0);
    await ui(
      page.getByRole("link", {
        name: "Movimento modal sintético",
        exact: true,
      }),
    ).toBeVisible();
  });
});

it("reads entities once, never a projection route, and shows a saved movement and its balance without reloading", async () => {
  const { context, page } = await signedIn();
  const account = await seedAccount(context, {
    nickname: "Conta cache sintética · Instituto Brasileiro de Reservas",
    maskedIdentifier: "4321",
  });
  await seedBalance(context, account.id, "125000.50");
  await seedEntry(context, account.id, {
    description: "Movimento cache inicial com descrição mais longa",
  });
  const { origin } = e2e();
  await applyDisplay(context, page, english);

  const reads = { projection: 0, snapshots: 0 };
  let documentNavigations = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.resourceType() === "document")
      documentNavigations += 1;
  });
  // The screens compute from synced entities: the old projection routes are never read.
  await page.route("**/api/accounts**", async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (
      request.method() === "GET" &&
      ["/api/accounts", "/api/accounts/balances"].includes(pathname)
    )
      reads.projection += 1;
    await route.continue();
  });
  await page.route("**/api/ledger/entries**", async (route) => {
    if (route.request().method() === "GET") reads.projection += 1;
    await route.continue();
  });
  const preloaded = new Set<string>();
  await page.route("**/api/sync/snapshot**", async (route) => {
    reads.snapshots += 1;
    for (const name of (
      new URL(route.request().url()).searchParams.get("collections") ?? ""
    ).split(","))
      preloaded.add(name);
    await route.continue();
  });

  await page.goto(`${origin}/app/transactions?accountId=${account.id}`);
  await ui(
    page.getByRole("link", {
      name: "Movimento cache inicial",
      exact: false,
    }),
  ).toBeVisible();
  expect(reads.projection).toBe(0);

  await page.locator('aside nav a[href="/app/accounts"]').click();
  await ui(
    page.getByRole("link", {
      name: "Conta cache sintética",
      exact: false,
    }),
  ).toBeVisible();
  await ui(
    page.locator(`#account-${account.id}-primary`).getByText(/124,975\.00/u),
  ).toBeVisible();
  // Every collection loads in the background after the first screen; count from there.
  await expect
    .poll(() => preloaded.size, { timeout: 15_000 })
    .toBe(Object.keys(syncCollections).length);
  const loaded = reads.snapshots;

  await page.goBack();
  await ui(
    page.getByRole("link", {
      name: "Movimento cache inicial",
      exact: false,
    }),
  ).toBeVisible();
  expect(reads).toEqual({ projection: 0, snapshots: loaded });

  const documentNavigationsBeforeSearch = documentNavigations;
  await page.getByPlaceholder("Search transactions").fill("cache");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await ui(page).toHaveURL(new RegExp(`/app/transactions\\?.*q=cache`, "u"));
  expect(documentNavigations).toBe(documentNavigationsBeforeSearch);
  const appliedFilters = new URL(page.url()).searchParams;
  expect(appliedFilters.get("kind")).toBeNull();
  expect(appliedFilters.get("status")).toBeNull();
  await ui(
    page.getByRole("link", {
      name: "Movimento cache inicial",
      exact: false,
    }),
  ).toBeVisible();
  expect(reads).toEqual({ projection: 0, snapshots: loaded });

  await page.locator('aside nav a[href="/app/accounts"]').click();
  await ui(
    page.locator(`#account-${account.id}-primary`).getByText(/124,975\.00/u),
  ).toBeVisible();
  await page.goBack();
  await ui(
    page.getByRole("link", {
      name: "Movimento cache inicial",
      exact: false,
    }),
  ).toBeVisible();
  expect(reads).toEqual({ projection: 0, snapshots: loaded });

  await page
    .getByRole("button", { name: "New transaction", exact: true })
    .click();
  await page.getByLabel("Amount", { exact: true }).fill("40,00");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Movimento cache confirmado com descrição longa");
  const saved = page.waitForResponse(
    (response) =>
      response.url() === `${origin}/api/ledger/entries` &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save transaction", exact: true })
    .click();
  expect((await saved).status()).toBe(201);
  await ui(
    page.getByRole("link", {
      name: "Movimento cache confirmado",
      exact: false,
    }),
  ).toBeVisible();

  await page.locator('aside nav a[href="/app/accounts"]').click();
  await ui(
    page.locator(`#account-${account.id}-primary`).getByText(/124,935\.00/u),
  ).toBeVisible();
  // The write's answer updated the list and the balance: nothing was loaded again.
  expect(reads).toEqual({ projection: 0, snapshots: loaded });

  const open = async (href: string) => {
    const desktopLink = page.locator(`aside nav a[href="${href}"]`);
    if (await desktopLink.isVisible()) {
      await desktopLink.click();
      return;
    }
    const trigger = page.getByRole("button", {
      name: /open navigation|abrir navegação/iu,
    });
    await trigger.click();
    await page.locator(`dialog[open] a[href="${href}"]`).click();
  };
  await mkdir(resolve("test-results/e2e"), { recursive: true });
  const visualDisplays = [
    { locale: "pt-BR", theme: "light", width: 360 },
    { locale: "en", theme: "dark", width: 768 },
    { locale: "pt-BR", theme: "dark", width: 1440 },
  ] as const;
  for (const display of visualDisplays) {
    await applyDisplay(context, page, display);
    await page.reload();
    await open("/app/accounts");
    await ui(
      page.getByRole("link", {
        name: /Conta cache sintética · Instituto Brasileiro de Reservas/u,
      }),
    ).toBeVisible();
    await expectNoOverflow(page);
    await expectAccessible(page);
    await page.screenshot({
      path: resolve(
        `test-results/e2e/accounts-cache-${display.locale}-${display.theme}-${display.width}.png`,
      ),
      fullPage: true,
    });
    await open("/app/transactions");
    await ui(
      page.getByRole("link", {
        name: /Movimento cache confirmado com descrição longa/u,
      }),
    ).toBeVisible();
    await expectNoOverflow(page);
    await expectAccessible(page);
    await page.screenshot({
      path: resolve(
        `test-results/e2e/transactions-cache-${display.locale}-${display.theme}-${display.width}.png`,
      ),
      fullPage: true,
    });
  }
});

describe("account history", () => {
  const description = "Movimento modal sintético";
  let context: BrowserContext;
  let accountId: string;
  let entryId: string;
  beforeAll(async () => {
    ({ context } = await signedInContext());
    accountId = (await seedAccount(context)).id;
    entryId = (await seedEntry(context, accountId, { description })).id;
  });
  const open = async (query = "") => {
    const page = await context.newPage();
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/accounts/${accountId}${query}`, {
      waitUntil: "domcontentloaded",
    });
    return {
      page,
      movement: page.getByRole("link", { name: description, exact: true }),
    };
  };
  it("lists the movement without edit buttons", async () => {
    const { page, movement } = await open();
    await ui(movement).toBeVisible();
    await ui(
      page.getByRole("button", { name: "Edit", exact: true }),
    ).toHaveCount(0);
  });
  it("filters by nature and offers the full list with the same filter", async () => {
    const { page, movement } = await open();
    await page
      .locator(`a[href="/app/accounts/${accountId}?view=income"]`)
      .click();
    await ui(movement).toHaveCount(0);
    await page
      .locator(`a[href="/app/accounts/${accountId}?view=expense"]`)
      .click();
    await ui(movement).toBeVisible();
    await ui(
      page.locator(
        `a[href="/app/transactions?accountId=${accountId}&kind=expense"]`,
      ),
    ).toBeVisible();
  });
  it("opens the movement for editing, without revision panels, and returns in context", async () => {
    const { page, movement } = await open("?view=expense");
    const href = await movement.getAttribute("href");
    expect(href).not.toBeNull();
    const destination = new URL(href!, e2e().origin).href;
    const navigation = page.waitForURL(destination, {
      waitUntil: "domcontentloaded",
    });
    await movement.click();
    await navigation;
    await ui(
      page.getByRole("button", { name: "Edit transaction", exact: true }),
    ).toBeVisible();
    await ui(page.getByText("Revision history")).toHaveCount(0);
    await page
      .getByRole("link", { name: "Back to account", exact: true })
      .click();
    await ui(page).toHaveURL(
      `${e2e().origin}/app/accounts/${accountId}?view=expense`,
    );
    await ui(movement).toBeVisible();
  });
  it("computes the movement detail from synced entities when revisiting from account history", async () => {
    const page = await context.newPage();
    await applyDisplay(context, page, english);
    const reads = watchEntityReads(page);
    await page.goto(`${e2e().origin}/app/accounts/${accountId}?view=expense`);
    const movement = page.getByRole("link", { name: description, exact: true });
    await ui(movement).toBeVisible();
    await movement.click();
    await ui(page).toHaveURL(
      new RegExp(`/app/transactions/${entryId}\\?`, "u"),
    );
    await ui(page.getByRole("heading", { name: description })).toBeVisible();

    await page
      .getByRole("link", { name: "Back to account", exact: true })
      .click();
    await ui(page).toHaveURL(
      `${e2e().origin}/app/accounts/${accountId}?view=expense`,
    );
    await ui(movement).toBeVisible();
    await movement.click();
    await ui(page.getByRole("heading", { name: description })).toBeVisible();
    expect(reads.projection).toEqual([]);
    const asked = reads.asked.flatMap((list) => list.split(","));
    expect(asked.length).toBe(new Set(asked).size);
    await page.close();
  });
  it("ignores an invalid view instead of failing", async () => {
    const { movement } = await open("?view=invalid");
    await ui(movement).toBeVisible();
  });
});

describe("cached movement lists after organization writes", () => {
  it("shows a saved view right away and drops it after deletion, also after returning to the list", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await seedEntry(context, account.id);
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/transactions?status=posted`);
    const name = "Synthetic posted view";

    await page.getByRole("button", { name: "Save view" }).click();
    const dialog = page.getByRole("dialog", { name: "Save filter view" });
    await dialog.getByRole("textbox", { name: "View name" }).fill(name);
    await dialog.getByRole("button", { name: "Save view" }).click();
    await ui(page.getByRole("link", { name })).toBeVisible();

    // Client-side navigation keeps the in-memory cache: the list must not be stale.
    await page.locator('nav a[href="/app/accounts"]').first().click();
    await page.waitForURL("**/app/accounts");
    await page.goBack();
    await ui(page.getByRole("link", { name })).toBeVisible();

    await page.getByRole("button", { name: `Delete view ${name}` }).click();
    await page
      .getByRole("dialog", { name: `Delete view ${name}?` })
      .getByRole("button", { name: "Delete view" })
      .click();
    await ui(page.getByRole("link", { name })).toHaveCount(0);
    await page.locator('nav a[href="/app/accounts"]').first().click();
    await page.waitForURL("**/app/accounts");
    await page.goBack();
    await ui(page.getByRole("button", { name: "Save view" })).toBeVisible();
    await ui(page.getByRole("link", { name })).toHaveCount(0);
    await context.close();
  });

  it("deletes a movement and brings it back with its receipt through Undo", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    const entry = await seedEntry(context, account.id);
    const upload = await context.request.post(
      `${e2e().origin}/api/ledger/entries/${entry.id}/attachments`,
      {
        headers: { Origin: e2e().origin },
        multipart: {
          file: {
            name: "synthetic-receipt.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("%PDF-1.4\n% synthetic receipt\n%%EOF\n"),
          },
        },
      },
    );
    expect(upload.ok(), await upload.text()).toBe(true);
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/transactions/${entry.id}`);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Delete this transaction?" })
      .getByRole("button", { name: "Delete transaction" })
      .click();
    await page.waitForURL(/\/app\/transactions(\?|$)/u);
    const row = page.locator(`a[href*="/app/transactions/${entry.id}"]`);
    await ui(page.getByText("Transaction deleted.")).toBeVisible();
    await ui(row).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await ui(page.getByText("Transaction restored.")).toBeVisible();
    await ui(row.first()).toBeVisible();
    // A fresh read, not what the browser still remembered.
    await page.goto(`${e2e().origin}/app/transactions/${entry.id}`);
    await ui(
      page.getByRole("button", { name: "Download synthetic-receipt.pdf" }),
    ).toBeVisible();
    await context.close();
  });

  it("does not bring back a deleted receipt when the cached movement detail reopens", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    const entry = await seedEntry(context, account.id);
    const fileName = "synthetic-receipt.pdf";
    const upload = await context.request.post(
      `${e2e().origin}/api/ledger/entries/${entry.id}/attachments`,
      {
        headers: { Origin: e2e().origin },
        multipart: {
          file: {
            name: fileName,
            mimeType: "application/pdf",
            buffer: Buffer.from("%PDF-1.4\n% synthetic receipt\n%%EOF\n"),
          },
        },
      },
    );
    expect(upload.ok(), await upload.text()).toBe(true);
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/transactions/${entry.id}`);

    await page.getByRole("button", { name: `Delete ${fileName}` }).click();
    await page
      .getByRole("dialog", { name: "Delete this receipt?" })
      .getByRole("button", { name: "Delete receipt" })
      .click();
    await ui(
      page.getByRole("button", { name: `Download ${fileName}` }),
    ).toHaveCount(0);

    await page.locator('nav a[href="/app/accounts"]').first().click();
    await page.waitForURL("**/app/accounts");
    await page.goBack();
    await ui(page.getByText("No receipts attached.")).toBeVisible();
    await ui(
      page.getByRole("button", { name: `Delete ${fileName}` }),
    ).toHaveCount(0);
    await context.close();
  });
});

it("narrows the records from the charts: a month, then a category", async () => {
  const { context, page } = await signedIn();
  const account = await seedAccount(context);
  await applyDisplay(context, page, english);
  const { label } = await api(context).post(
    "/api/ledger/labels",
    {
      type: "category",
      name: "Mercado sintético",
      icon: "food",
      parentId: null,
    },
    201,
  );
  const add = (description: string, date: string, extra: object = {}) =>
    seedEntry(context, account.id, { description, date, ...extra });
  await add("Compra de setembro", "2026-09-10", { categoryId: label.id });
  await add("Compra de outubro", "2026-10-10", { categoryId: label.id });
  await add("Outra de outubro", "2026-10-11", { amount: "900.00" });
  await page.goto(`${e2e().origin}/app/transactions`);
  await page.getByRole("button", { name: "Charts", exact: true }).click();
  const monthly = page.locator('[data-chart-graphic="monthly"]');
  await ui(monthly.locator("svg").first()).toBeVisible();
  const area = (await monthly.boundingBox())!;
  // The band of the second of two months, above its bars: the whole band answers.
  await monthly.click({ position: { x: area.width * 0.8, y: 20 } });
  await ui(page).toHaveURL(/from=2026-10-01&to=2026-10-31/u);
  await ui(page.getByText("Compra de outubro")).toBeVisible();
  await ui(page.getByText("Compra de setembro")).toHaveCount(0);

  await page
    .getByRole("button", { name: "Hide uncategorized", exact: true })
    .click();
  const categories = page.locator('[data-chart-graphic="categories"]');
  await ui(categories.getByText(/^Mercado/u)).toBeVisible();
  const box = (await categories.boundingBox())!;
  await categories.click({
    position: { x: box.width / 2, y: box.height / 2 - 16 },
  });
  await ui(page).toHaveURL(new RegExp(`categoryId=${label.id}`, "u"));
  await ui(page.getByText("Compra de outubro")).toBeVisible();
  await ui(page.getByText("Outra de outubro")).toHaveCount(0);
  await ui(page.getByRole("combobox", { name: "Category" })).toHaveText(
    /Mercado sintético/u,
  );
});

import { describe, expect, it } from "vitest";
import type { Page } from "@playwright/test";
import {
  applyDisplay,
  e2e,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";
import { todayInBrazil } from "@/lib/brazil-date";
import { syncCollections } from "@/modules/sync/contracts/collections";

setupBrowser();

const english = { locale: "en", theme: "light", width: 1440 } as const;
/** Routes that answered whole screens before entity sync; the browser must not read them. */
const projections = [
  /^\/api\/accounts$/u,
  /^\/api\/accounts\/balances$/u,
  /^\/api\/ledger\/entries$/u,
  /^\/api\/cards\/collection$/u,
  /^\/api\/overview\/page$/u,
];
function watch(page: Page) {
  const reads = {
    projection: [] as string[],
    snapshots: 0,
    asked: [] as string[],
  };
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const { pathname } = new URL(request.url());
    if (pathname === "/api/sync/snapshot") {
      reads.snapshots += 1;
      reads.asked.push(
        new URL(request.url()).searchParams.get("collections") ?? "",
      );
    }
    if (projections.some((route) => route.test(pathname)))
      reads.projection.push(pathname);
  });
  return reads;
}
const go = async (page: Page, href: string) => {
  await page.locator(`aside nav a[href="${href}"]`).click();
  await ui(page).toHaveURL(new RegExp(`${href}$`, "u"));
};

describe("entity sync in the browser", () => {
  it("shows a new movement on Accounts, Cards and the overview without a skeleton or a projection read", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context, {
      nickname: "Conta de sincronização sintética",
    });
    await seedBalance(context, account.id, "1000.00");
    await applyDisplay(context, page, english);
    const reads = watch(page);
    await page.goto(`${e2e().origin}/app/accounts`);
    await ui(page.getByText(/1,000\.00/u).first()).toBeVisible();
    // Every collection loads in the background after the first screen.
    const requested = () =>
      new Set(reads.asked.flatMap((list) => list.split(",")));
    await expect
      .poll(() => requested().size, { timeout: 15_000 })
      .toBe(Object.keys(syncCollections).length);
    const loaded = reads.snapshots;

    await go(page, "/app/transactions");
    await page
      .getByRole("button", { name: "New transaction", exact: true })
      .click();
    await page.getByLabel("Amount (BRL)", { exact: true }).fill("123,45");
    await page
      .getByLabel("Source account date", { exact: true })
      .fill(todayInBrazil());
    await page
      .getByLabel("Description", { exact: true })
      .fill("Compra de sincronização");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save transaction", exact: true })
      .click();
    await ui(page.getByRole("dialog")).toHaveCount(0);
    await ui(
      page.getByRole("link", { name: "Compra de sincronização", exact: false }),
    ).toBeVisible();

    await go(page, "/app/accounts");
    await ui(page.getByText(/876\.55/u).first()).toBeVisible();
    await ui(page.locator("main [data-page-skeleton]")).toHaveCount(0);

    await go(page, "/app/cards");
    await ui(page.getByRole("heading", { level: 1 })).toBeVisible();
    await ui(page.locator("main [data-page-skeleton]")).toHaveCount(0);

    await go(page, "/app");
    await ui(page.getByText(/876\.55/u).first()).toBeVisible();
    await ui(page.getByText(/123\.45/u).first()).toBeVisible();
    await ui(page.locator("main [data-page-skeleton]")).toHaveCount(0);

    expect(reads.projection).toEqual([]);
    // Nothing was loaded again, and no collection was ever asked twice.
    expect(reads.snapshots).toBe(loaded);
    const asked = reads.asked.flatMap((list) => list.split(","));
    expect(asked.length).toBe(new Set(asked).size);
    await context.close();
  });

  it("shows a change made in another context after the window regains focus", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context, {
      nickname: "Conta de outro contexto sintética",
    });
    await seedBalance(context, account.id, "500.00");
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/accounts`);
    await ui(page.getByText(/500\.00/u).first()).toBeVisible();

    // Another tab or device: the API, outside this page.
    await seedEntry(context, account.id, { amount: "20.00" });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await ui(page.getByText(/480\.00/u).first()).toBeVisible();
    await context.close();
  });
});

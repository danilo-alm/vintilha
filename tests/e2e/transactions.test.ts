import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  applyDisplay,
  e2e,
  signedIn,
  signedInContext,
  ui,
  setupBrowser,
} from "./support/harness";
import { seedAccount, seedEntry } from "./support/seed";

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
  const summary = page.locator('section[aria-label="Known movements"]');
  await ui(summary).toBeVisible();

  const captureFrames = (count: number) =>
    summary.evaluate(async (region, frameCount) => {
      const header = document.querySelector("header");
      const main = document.querySelector("#main");
      const grid = region.querySelector("div.grid");
      const card = region.querySelector('[data-slot="card"]');
      if (!header || !main || !grid || !card)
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
          columns: getComputedStyle(grid)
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

  const filters = page.locator("form details");
  await filters.locator("summary").click();
  await ui(filters).toHaveAttribute("open", "");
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
    await page.getByLabel("Amount (BRL)", { exact: true }).fill("25,50");
    await page
      .getByLabel("Source account date", { exact: true })
      .fill(todayInBrazil());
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

describe("account history", () => {
  const description = "Movimento modal sintético";
  let context: BrowserContext;
  let accountId: string;
  beforeAll(async () => {
    ({ context } = await signedInContext());
    accountId = (await seedAccount(context)).id;
    await seedEntry(context, accountId, { description });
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
  it("ignores an invalid view instead of failing", async () => {
    const { movement } = await open("?view=invalid");
    await ui(movement).toBeVisible();
  });
});

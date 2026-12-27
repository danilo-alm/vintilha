import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";

setupBrowser();

const english = { locale: "en", theme: "light", width: 1440 } as const;

it("opens the planning on the agenda and computes its five screens from synced entities, reading each collection once", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, english);
  const reads = watchEntityReads(page);
  const heading = (name: string) =>
    ui(page.getByRole("heading", { name, exact: true, level: 1 }));

  await page.goto(`${origin}/app/planning`);
  // The address of the area leads to its first page, also in the menu.
  await ui(page).toHaveURL(`${origin}/app/planning/agenda`);
  await heading("Planning").toBeVisible();
  await page.getByRole("link", { name: "Limits", exact: true }).click();
  await ui(
    page.getByRole("button", { name: "New limit", exact: true }),
  ).toBeVisible();
  const months = page.getByRole("navigation", { name: "Browse by month" });
  await months.getByRole("link", { name: /Previous month/u }).click();
  await ui(page).toHaveURL(/month=/u);
  await months.getByRole("link", { name: /Next month/u }).click();
  await heading("Planning").toBeVisible();
  await page.getByRole("link", { name: "Envelopes", exact: true }).click();
  await ui(page).toHaveURL(/\/envelopes/u);
  await page.locator('a[href="/app/planning/goals"]').click();
  await ui(
    page.getByRole("button", { name: "New goal" }).first(),
  ).toBeVisible();
  await page.locator('a[href="/app/planning/projection"]').click();
  await page.getByRole("button", { name: /^Project until when/u }).click();
  await page.getByRole("menuitemradio", { name: "Another date" }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await ui(page).toHaveURL(/until=/u);
  await page
    .locator('[data-control=area] a[href="/app/planning/agenda"]')
    .click();
  await ui(page.getByRole("link", { name: "List", exact: true })).toBeVisible();

  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
});

describe("goals", () => {
  it("creates a goal from the dialog", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/planning/goals`);
    await page.getByRole("button", { name: "New goal", exact: true }).click();
    await page.getByRole("button", { name: /^Save for something/u }).click();
    await page.getByLabel("Name", { exact: true }).fill("Meta sintética");
    await page
      .getByLabel("How much do you need?", { exact: true })
      .fill("1200");
    await page
      .getByRole("button", { name: "Create goal", exact: true })
      .click();
    await ui(
      page.getByRole("heading", { name: "Meta sintética", exact: true }),
    ).toBeVisible();
  });
});

describe("scenarios", () => {
  it("keeps the result open after simulating, and saving refreshes the collection", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    await applyDisplay(context, page, english);
    await page.goto(`${origin}/app/planning/projection`);
    await page
      .getByRole("button", { name: "New scenario", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "New scenario",
      exact: true,
    });
    await dialog
      .getByLabel("Name", { exact: true })
      .first()
      .fill("Cenário modal sintético");
    await dialog.getByLabel("Amount", { exact: true }).fill("100");
    await dialog.getByRole("button", { name: "Simulate", exact: true }).click();
    await ui(
      dialog.getByRole("heading", { name: "Simulation result", exact: true }),
    ).toBeFocused();
    await ui(dialog).toBeVisible();
    await dialog
      .getByRole("button", { name: "Save scenario", exact: true })
      .click();
    await ui(dialog).toHaveCount(0);
    await ui(page).toHaveURL(`${origin}/app/planning/projection`);
    const saved = page
      .getByRole("listitem")
      .filter({ hasText: "Cenário modal sintético" });
    await ui(saved).toBeVisible();
    await saved.getByRole("button", { name: "Run", exact: true }).click();
    await ui(
      page
        .getByRole("dialog")
        .getByRole("heading", { name: "Simulation result", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await ui(page.getByRole("dialog")).toHaveCount(0);
  });
});

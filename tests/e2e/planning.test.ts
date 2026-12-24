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

it("computes the planning home and its five screens from synced entities, reading each collection once", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, english);
  const reads = watchEntityReads(page);
  const heading = (name: string) =>
    ui(page.getByRole("heading", { name, exact: true, level: 1 }));

  await page.goto(`${origin}/app/planning`);
  await heading("Planning").toBeVisible();
  await page.getByRole("link", { name: "Budgets", exact: true }).click();
  await ui(
    page.getByRole("button", { name: "New budget", exact: true }),
  ).toBeVisible();
  const months = page.getByRole("navigation", { name: "Browse by month" });
  await months.getByRole("link", { name: /Previous month/u }).click();
  await ui(page).toHaveURL(/month=/u);
  await months.getByRole("link", { name: /Next month/u }).click();
  await heading("Budgets").toBeVisible();
  await page.getByRole("link", { name: "Envelopes", exact: true }).click();
  await ui(page).toHaveURL(/\/envelopes/u);
  await page.locator('a[href="/app/planning/goals"]').click();
  await heading("Goals").toBeVisible();
  await page.locator('a[href="/app/planning/projection"]').click();
  await heading("Projection").toBeVisible();
  await page.getByText("Change date or reserves", { exact: true }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await ui(page).toHaveURL(/until=/u);
  await page.locator('a[href="/app/planning/agenda"]').click();
  await heading("Calendar").toBeVisible();
  await page.getByRole("link", { name: "Summary", exact: true }).click();
  await heading("Planning").toBeVisible();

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
    await page.keyboard.press("Enter");
    await page.getByLabel("Target amount", { exact: true }).fill("120000");
    await page.keyboard.press("Enter");
    await page
      .getByRole("button", { name: "No deadline", exact: true })
      .click();
    await page.getByRole("button", { name: "Save goal", exact: true }).click();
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
    await dialog.getByLabel("Amount", { exact: true }).fill("10000");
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

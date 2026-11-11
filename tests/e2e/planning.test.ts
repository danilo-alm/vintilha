import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

const english = { locale: "en", theme: "light", width: 1440 } as const;

describe("planning summary", () => {
  it("reuses the authorized summary after visiting a planning detail", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    await applyDisplay(context, page, english);
    let summaryReads = 0;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        request.method() === "GET" &&
        url.pathname === "/api/planning/summary"
      )
        summaryReads += 1;
    });

    const firstSummary = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/planning/summary",
    );
    await page.goto(`${origin}/app/planning`);
    expect((await firstSummary).status()).toBe(200);
    await ui(
      page.getByRole("heading", { name: "Planning", exact: true }),
    ).toBeVisible();
    expect(summaryReads).toBe(1);
    await page.getByRole("link", { name: "Budgets", exact: true }).click();
    await ui(
      page.getByRole("button", { name: "New budget", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Summary", exact: true }).click();
    await ui(
      page.getByRole("heading", { name: "Planning", exact: true }),
    ).toBeVisible();
    expect(summaryReads).toBe(1);
  });
});

it("reuses the five planning detail queries and keeps month and date filters distinct", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await applyDisplay(context, page, english);
  const reads = new Map<string, number>();
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/planning/pages/")) return;
    const section = url.pathname.split("/").at(-1)!;
    reads.set(section, (reads.get(section) ?? 0) + 1);
  });
  const count = (section: string) => reads.get(section) ?? 0;

  await page.goto(`${origin}/app/planning/budgets`);
  await ui(
    page.getByRole("heading", { name: "Budgets", exact: true }),
  ).toBeVisible();
  expect(count("budgets")).toBe(1);
  await page
    .getByRole("navigation", { name: "Browse by month" })
    .getByRole("link", { name: /Previous month/u })
    .click();
  await expect.poll(() => count("budgets")).toBe(2);
  await page
    .getByRole("navigation", { name: "Browse by month" })
    .getByRole("link", { name: /Next month/u })
    .click();
  await ui(
    page.getByRole("heading", { name: "Budgets", exact: true }),
  ).toBeVisible();
  expect(count("budgets")).toBe(2);

  await page.getByRole("link", { name: "Envelopes", exact: true }).click();
  await ui(
    page.getByRole("heading", { name: "Budgets", exact: true }),
  ).toBeVisible();
  await expect.poll(() => count("envelopes")).toBe(1);
  await page.getByRole("link", { name: "Limits", exact: true }).click();
  await ui(
    page.getByRole("heading", { name: "Budgets", exact: true }),
  ).toBeVisible();
  expect(count("budgets")).toBe(2);

  await page.locator('a[href="/app/planning/goals"]').click();
  await ui(
    page.getByRole("heading", { name: "Goals and reserve", exact: true }),
  ).toBeVisible();
  await page.locator('a[href="/app/planning/projection"]').click();
  await ui(
    page.getByRole("heading", {
      name: "Projection and scenarios",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(() => count("projection")).toBe(2);
  await page.locator('a[href="/app/planning/agenda"]').click();
  await ui(
    page.getByRole("heading", { name: "Agenda and recurrences", exact: true }),
  ).toBeVisible();
  await page.locator('a[href="/app/planning/goals"]').click();
  await ui(
    page.getByRole("heading", { name: "Goals and reserve", exact: true }),
  ).toBeVisible();
  expect(count("goals")).toBe(1);
  expect(count("agenda")).toBe(1);
});

describe("goals", () => {
  it("creates a goal from the dialog", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, english);
    await page.goto(`${e2e().origin}/app/planning/goals`);
    await page.getByRole("button", { name: "New goal", exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill("Meta sintética");
    await page.getByLabel("Target amount", { exact: true }).fill("120000");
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
    await dialog.getByLabel("Amount (R$)", { exact: true }).fill("10000");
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

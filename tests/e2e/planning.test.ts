import { describe, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

const english = { locale: "en", theme: "light", width: 1440 } as const;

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

import { describe, it } from "vitest";
import type { Page } from "@playwright/test";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

async function openAssetDialog() {
  const { context, page } = await signedIn();
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  await page.goto(`${e2e().origin}/app/investments`);
  await page.getByRole("button", { name: "New asset", exact: true }).click();
  return page;
}
const submit = (page: Page) =>
  page.getByRole("button", { name: "Register asset", exact: true }).click();
const name = (page: Page) => page.getByLabel("Name", { exact: true });
const assets = "**/api/investments/assets";

describe("new asset dialog", () => {
  it("points to the missing field without sending", async () => {
    const page = await openAssetDialog();
    await submit(page);
    await ui(name(page)).toBeFocused();
    await ui(name(page)).toHaveAttribute("aria-invalid", "true");
  });
  it("keeps the draft and stays usable when the request fails", async () => {
    const page = await openAssetDialog();
    await name(page).fill("Ativo sintético");
    await page.route(assets, async (route) => {
      if (route.request().method() === "POST")
        await route.fulfill({ status: 503, json: {} });
      else await route.continue();
    });
    await submit(page);
    await ui(
      page.getByRole("dialog", { name: "New asset", exact: true }),
    ).toBeVisible();
    // Scoped to the dialog: the framework's route announcer also has the alert role.
    await ui(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    await ui(name(page)).toHaveValue("Ativo sintético");
  });
  it("cannot be dismissed while saving, and shows the asset afterwards", async () => {
    const page = await openAssetDialog();
    await name(page).fill("Ativo sintético");
    let finish!: () => void;
    const held = new Promise<void>((done) => {
      finish = done;
    });
    await page.route(assets, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await submit(page);
    await ui(
      page.getByRole("button", { name: "Close", exact: true }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await ui(
      page.getByRole("dialog", { name: "New asset", exact: true }),
    ).toBeVisible();
    finish();
    await ui(
      page.getByRole("link", { name: /^Ativo sintético/u }),
    ).toBeVisible();
    await ui(page).toHaveURL(/\/app\/investments$/u);
  });
});

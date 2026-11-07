import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  expectNoOverflow,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

const phone = { locale: "pt-BR", theme: "light", width: 360 } as const;

describe("navigation drawer on a phone (D-43)", () => {
  it("reaches a module through the drawer, keeping only the top controls", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/app`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("button", { name: "Abrir navegação", exact: true })
      .click();
    await page
      .getByRole("navigation", { name: "Navegação principal" })
      .getByRole("link", { name: "Cartões", exact: true })
      .click();
    await ui(page).toHaveURL(/\/app\/cards$/);
    const header = page.locator("header");
    await ui(header.getByRole("button", { name: /^Idioma/ })).toHaveCount(0);
    // D-48: the theme is back on the top bar, and it still fits.
    await ui(
      header.getByRole("button", { name: "Tema", exact: true }),
    ).toHaveCount(1);
    await expectNoOverflow(page);
  });
});

describe("theme menu in the top bar (D-48)", () => {
  it.each([
    ["Escuro", /dark/u],
    ["Claro", /light/u],
  ])("applies %s and keeps it after reloading", async (name, expected) => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/app`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .locator("header")
      .getByRole("button", { name: "Tema", exact: true })
      .click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
    await ui(page.locator("html")).toHaveClass(expected);
    await page.reload({ waitUntil: "domcontentloaded" });
    await ui(
      page.locator("header").getByRole("button", { name: "Tema", exact: true }),
    ).toBeVisible();
    await ui(page.locator("html")).toHaveClass(expected);
  });
});

describe("display preferences in settings", () => {
  it("opens its selects without moving the section", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, phone);
    await page.goto(`${e2e().origin}/app/settings`);
    const display = page.getByRole("region", {
      name: "Exibição",
      exact: true,
      includeHidden: true,
    });
    const language = display.getByRole("combobox", {
      name: "Idioma",
      exact: true,
    });
    const theme = display.getByRole("combobox", { name: "Tema", exact: true });
    await ui(language).toContainText("Português (Brasil)");
    await ui(
      page.getByRole("button", { name: "Ocultar valores", exact: true }),
    ).toHaveCount(1);
    // Clicking scrolls an off-screen control into view: only the menu opening must not move it.
    await theme.scrollIntoViewIfNeeded();
    const bounds = await display.boundingBox();
    for (const control of [language, theme]) {
      await control.click();
      await ui(page.getByRole("listbox")).toBeVisible();
      expect(await display.boundingBox()).toEqual(bounds);
      expect(
        await display.evaluate(
          (element) => element.querySelector("div")?.scrollTop,
        ),
      ).toBe(0);
      await page.keyboard.press("Escape");
      await ui(control).toBeFocused();
    }
  });
});

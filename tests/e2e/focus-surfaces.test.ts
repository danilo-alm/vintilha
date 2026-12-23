import type { Page } from "@playwright/test";
import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";

setupBrowser();

/** What the user sees on whatever holds focus: the painted outline, whatever the element is. */
const ring = (page: Page) =>
  page.evaluate(
    () =>
      getComputedStyle(document.activeElement as HTMLElement).outlineStyle !==
      "none",
  );

const display = { locale: "en", theme: "light" } as const;

/*
 * Chromium paints :focus-visible on script focus only after a key press, so these reach the defect
 * by keyboard. WebKit paints it after a plain click; the rule under test does not depend on how.
 */
describe("focus ring", () => {
  it("does not mark the navigation drawer as selected when it opens", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, { ...display, width: 390 });
    await page.goto(`${e2e().origin}/app`);
    await page.locator('button[aria-haspopup="dialog"]').first().focus();
    await page.keyboard.press("Enter");
    const drawer = page.locator("dialog[open]");
    await ui(drawer).toBeVisible();
    await ui(drawer).toBeFocused();
    expect(await ring(page)).toBe(false);
  });

  it("hides the pointer-close outline and keeps the keyboard-close outline", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, { ...display, width: 390 });
    await page.goto(`${e2e().origin}/app`);
    const trigger = page.getByRole("button", {
      name: "More: Open navigation",
      exact: true,
    });
    await trigger.click();
    await page
      .getByRole("button", { name: "Close navigation", exact: true })
      .click();
    await ui(trigger).toBeFocused();
    expect(await ring(page)).toBe(false);

    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await ui(trigger).toBeFocused();
    expect(await ring(page)).toBe(true);
    await trigger.evaluate((button) =>
      button.setAttribute("data-suppress-focus-ring", ""),
    );
    expect(await ring(page)).toBe(false);
    await trigger.evaluate((button) =>
      button.removeAttribute("data-suppress-focus-ring"),
    );
    expect(await ring(page)).toBe(true);

    await page.keyboard.press("Enter");
    await ui(page.locator("dialog[open]")).toBeVisible();
    await page.keyboard.press("Escape");
    await ui(trigger).toBeFocused();
    expect(await ring(page)).toBe(true);
  });

  it("does not mark a failed sign-in notice as selected", async () => {
    const { context, page } = await signedIn();
    await context.clearCookies();
    await applyDisplay(context, page, { ...display, width: 390 });
    await page.goto(`${e2e().origin}/login`);
    await page.locator('input[type="email"]').fill("nobody@example.test");
    await page.locator('input[type="password"]').fill("wrong-synthetic-pass");
    await page.keyboard.press("Enter");
    const notice = page.getByRole("alert").first();
    await ui(notice).toBeVisible();
    await ui(notice).toBeFocused();
    expect(await ring(page)).toBe(false);
  });

  it("separates what only script can focus from what the keyboard reaches", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, { ...display, width: 1440 });
    await page.goto(`${e2e().origin}/app`);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div id="probes">
          <h2 id="heading" tabindex="-1">Synthetic heading</h2>
          <p id="notice" tabindex="-1" role="alert">Synthetic notice</p>
          <div id="popover" popover tabindex="-1">Synthetic popover</div>
          <button id="item" role="menuitem" tabindex="-1">Synthetic item</button>
          <a id="link" href="#probes" tabindex="-1">Synthetic link</a>
          <div id="custom" role="option" tabindex="-1">Synthetic option</div>
          <button id="plain">Synthetic button</button>
        </div>`,
      );
      document.getElementById("popover")?.showPopover();
    });
    const after = async (id: string) => {
      await page.keyboard.press("Shift");
      await page.evaluate(
        (target) => document.getElementById(target)?.focus(),
        id,
      );
      await ui(page.locator(`#${id}`)).toBeFocused();
      return ring(page);
    };
    for (const id of ["heading", "notice", "popover"])
      expect(await after(id), id).toBe(false);
    for (const id of ["item", "link", "custom", "plain"])
      expect(await after(id), id).toBe(true);
  });

  it("keeps showing keyboard users where they are in a menu and on its way back", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, { ...display, width: 1440 });
    await page.goto(`${e2e().origin}/app`);
    await page.keyboard.press("Tab");
    expect(await ring(page)).toBe(true);
    const trigger = page.locator('header button[aria-haspopup="menu"]').first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await ui(page.getByRole("menu").first()).toBeVisible();
    await page.keyboard.press("ArrowDown");
    expect(await ring(page)).toBe(true);
    await page.keyboard.press("Escape");
    await ui(trigger).toBeFocused();
    expect(await ring(page)).toBe(true);
  });
});

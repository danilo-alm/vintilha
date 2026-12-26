import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  api,
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  signedIn,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";

setupBrowser();

const displays: Required<Display>[] = [
  { locale: "pt-BR", theme: "light", width: 360, height: 800 },
  { locale: "en", theme: "dark", width: 1440, height: 900 },
  { locale: "en", theme: "light", width: 768, height: 700 },
  { locale: "pt-BR", theme: "dark", width: 320, height: 568 },
];

describe("contextual help (D-42)", () => {
  it.each(displays.map((display) => [displayName(display), display] as const))(
    "opens without shifting the form and preserves its parent dialog (%s)",
    async (_, display) => {
      const { origin } = e2e();
      const { locale, width, height } = display;
      // Real motion on purpose: this scenario covers the animated dialog and popover paths.
      const { context, page } = await signedIn({
        reducedMotion: "no-preference",
      });
      await applyDisplay(context, page, display);
      const pt = locale === "pt-BR";
      await api(context).post(
        "/api/planning/goals",
        {
          kind: "goal",
          name: "Meta sintética",
          target: "1200.00",
          deadline: null,
          priority: 1,
          accountId: null,
          categoryId: null,
          emergencyMonths: null,
          essentialCategoryIds: [],
          essentialMonthly: null,
        },
        201,
      );
      await page.goto(`${origin}/app/planning/goals`);
      const pageHelp = page.getByRole("button", {
        name: pt
          ? "Ajuda sobre Guardado para metas"
          : "Help about Saved for goals",
        exact: true,
      });
      await pageHelp.click();
      await ui(page.locator("[popover]:popover-open")).toBeVisible();
      await page.keyboard.press("Escape");
      await ui(pageHelp).toBeFocused();
      const title = pt ? "Nova meta" : "New goal";
      const trigger = page.getByRole("button", { name: title, exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: title, exact: true });
      const help = dialog.getByRole("button", {
        name: pt
          ? "Ajuda sobre Para que você quer guardar?"
          : "Help about What do you want to save for?",
        exact: true,
      });
      const explanation = dialog.getByText(
        pt ? "Conta anual:" : "Yearly bill:",
        {
          exact: false,
        },
      );
      await ui(explanation).not.toBeVisible();
      await help.focus();
      await ui(explanation).not.toBeVisible();
      // The baseline must not be taken while the dialog is still sliding in.
      await dialog.evaluate((element) =>
        Promise.allSettled(
          element.getAnimations().map((animation) => animation.finished),
        ),
      );
      const formBefore = await dialog
        .locator("[data-dialog-body]")
        .boundingBox();
      await page.keyboard.press("Enter");
      await ui(explanation).toBeVisible();
      await ui(help).toHaveAttribute("aria-expanded", "true");
      const popup = dialog.locator("[popover]:popover-open");
      // Contrast and position are those of the settled help, not of its fade.
      await popup.evaluate((element) =>
        Promise.allSettled(
          element.getAnimations().map((animation) => animation.finished),
        ),
      );
      const bounds = await popup.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
      expect(await dialog.locator("[data-dialog-body]").boundingBox()).toEqual(
        formBefore,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await expectAccessible(page);
      await mkdir(resolve("test-results/e2e"), { recursive: true });
      await page.screenshot({
        path: resolve(`test-results/e2e/help-goals-${locale}-${width}.png`),
      });
      await page.keyboard.press("Escape");
      await ui(explanation).not.toBeVisible();
      await ui(dialog).toBeVisible();
      await ui(help).toBeFocused();
      await page.keyboard.press("Space");
      await ui(explanation).toBeVisible();
      await popup
        .getByRole("button", {
          name: pt ? "Fechar ajuda" : "Close help",
          exact: true,
        })
        .click();
      await ui(help).toBeFocused();
      await help.click();
      await ui(explanation).toBeVisible();
      await help.click();
      await ui(explanation).not.toBeVisible();
      await help.click();
      await ui(explanation).toBeVisible();
      await dialog.getByRole("heading", { name: title, exact: true }).click();
      await ui(explanation).not.toBeVisible();
      await dialog
        .getByRole("button", {
          name: pt ? /^Juntar para algo/u : /^Save for something/u,
        })
        .click();
      await dialog
        .getByLabel(pt ? "Nome" : "Name", { exact: true })
        .fill(
          "Meta sintética com nome longo para conferir a largura disponível",
        );
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      await dialog
        .getByRole("button", {
          name: pt ? "Criar meta" : "Create goal",
          exact: true,
        })
        .click();
      await ui(dialog.getByRole("alert")).toBeVisible();
      await ui(
        dialog.getByLabel(pt ? "Quanto precisa?" : "How much do you need?", {
          exact: true,
        }),
      ).toHaveAttribute("aria-invalid", "true");
      await page.keyboard.press("Escape");
      await ui(dialog).toHaveCount(0);
      await ui(trigger).toBeFocused();
    },
  );
  it("has a 44 px target and the same overlay behavior by touch", async () => {
    const { origin } = e2e();
    const { context: touch, page: phone } = await signedIn({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await touch.addCookies([
      { name: "vintilha-locale", value: "pt-BR", url: origin },
    ]);
    await phone.goto(`${origin}/app/planning/goals`);
    await phone.getByRole("button", { name: "Nova meta", exact: true }).tap();
    const touchHelp = phone.getByRole("button", {
      name: "Ajuda sobre Para que você quer guardar?",
      exact: true,
    });
    const target = await touchHelp.boundingBox();
    expect(target!.width).toBeGreaterThanOrEqual(44);
    expect(target!.height).toBeGreaterThanOrEqual(44);
    await touchHelp.tap();
    await ui(phone.getByText("Conta anual:", { exact: false })).toBeVisible();
    await phone
      .getByRole("button", { name: "Fechar ajuda", exact: true })
      .tap();
    await ui(
      phone.getByRole("dialog", { name: "Nova meta", exact: true }),
    ).toBeVisible();
    await touch.close();
  });
});

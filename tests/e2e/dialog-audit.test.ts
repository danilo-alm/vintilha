import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  expectNoLeftover,
  signedInContext,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";
import { seedFinancialSpace } from "./support/seed";

setupBrowser();

interface Dialog {
  key: string;
  path: (cardPath: string) => string;
  en: { trigger: string; title: string };
  pt: { trigger: string; title: string };
}
const same = (en: string, pt: string, key: string, path: string): Dialog => ({
  key,
  path: () => path,
  en: { trigger: en, title: en },
  pt: { trigger: pt, title: pt },
});
const dialogs: Dialog[] = [
  {
    key: "charges",
    path: (cardPath) => cardPath,
    en: { trigger: "New transaction", title: "New card transaction" },
    pt: {
      trigger: "Novo lançamento",
      title: "Novo lançamento no cartão",
    },
  },
  same("New account", "Nova conta", "accounts", "/app/accounts"),
  same(
    "New transaction",
    "Novo lançamento",
    "transactions",
    "/app/transactions",
  ),
  same("New card", "Novo cartão", "cards", "/app/cards"),
  same("New asset", "Novo ativo", "investments", "/app/investments"),
  same(
    "Add an asset or debt",
    "Adicionar bem ou dívida",
    "net-worth",
    "/app/investments/net-worth",
  ),
  same("New limit", "Novo limite", "budgets", "/app/planning/budgets"),
  same("New recurrence", "Nova recorrência", "agenda", "/app/planning/agenda"),
  same("New goal", "Nova meta", "goals", "/app/planning/goals"),
  same(
    "Start reconciliation",
    "Iniciar conciliação",
    "reconciliation",
    "/app/reconciliation",
  ),
  same("New shared expense", "Novo acerto", "sharing", "/app/sharing"),
  same("Enter rate", "Informar taxa", "rates", "/app/accounts/rates"),
  same("New scenario", "Novo cenário", "scenarios", "/app/planning/projection"),
];
const everyDialog = (key: string) => key.length > 0;
const smallSet = (key: string) =>
  ["investments", "scenarios", "charges"].includes(key);
const layouts: { display: Display; includes: (key: string) => boolean }[] = [
  {
    display: { locale: "en", theme: "dark", width: 1440, height: 900 },
    includes: everyDialog,
  },
  {
    display: { locale: "pt-BR", theme: "light", width: 360, height: 800 },
    includes: everyDialog,
  },
  {
    display: { locale: "en", theme: "light", width: 768, height: 700 },
    includes: smallSet,
  },
  {
    display: { locale: "pt-BR", theme: "dark", width: 320, height: 568 },
    includes: smallSet,
  },
];

describe("contextual creation dialogs", () => {
  let context: BrowserContext;
  let cardPath: string;
  beforeAll(async () => {
    ({ context } = await signedInContext());
    const { card } = await seedFinancialSpace(context);
    cardPath = `/app/cards/${card.id}`;
  });
  for (const { display, includes } of layouts)
    describe(displayName(display), () => {
      it.each(
        dialogs
          .filter((item) => includes(item.key))
          .map((item) => [item.key, item] as const),
      )("%s opens contained, keeps focus and returns it", async (_, item) => {
        const { origin } = e2e();
        const { width, height } = display;
        const copy = display.locale === "en" ? item.en : item.pt;
        const path = item.path(cardPath);
        const page = await context.newPage();
        await applyDisplay(context, page, display);
        await page.goto(`${origin}${path}`, {
          waitUntil: "domcontentloaded",
        });
        await ui(page.getByRole("dialog")).toHaveCount(0);
        const trigger = page
          .getByRole("button", { name: copy.trigger, exact: true })
          .first();
        await trigger.click();
        const dialog = page.getByRole("dialog", {
          name: copy.title,
          exact: true,
        });
        await ui(dialog).toBeVisible();
        const bounds = await dialog.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height!);
        expect(
          await dialog.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
          ),
        ).toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);
        await expectNoLeftover(dialog);
        const holdsFocus = () =>
          dialog.evaluate((element) =>
            element.contains(document.activeElement),
          );
        expect(await holdsFocus()).toBe(true);
        await page.keyboard.press("Shift+Tab");
        expect(await holdsFocus()).toBe(true);
        // A closed list to choose from; the ticker field of an asset is typed in.
        const select = dialog.locator("button[role=combobox]").first();
        if (item.key === "scenarios") await ui(select).toHaveCount(1);
        if (await select.count()) {
          await select.click();
          await ui(page.getByRole("listbox")).toBeVisible();
          await page.keyboard.press("Escape");
          await ui(dialog).toBeVisible();
          await ui(select).toBeFocused();
        }
        // What the fixed footer covers comes out from under it by scrolling.
        await dialog
          .locator("[data-dialog-body]")
          .evaluate((body) => body.scrollTo(0, body.scrollHeight));
        if (width === 1440 || width === 360)
          await expectAccessible(page, `${path} dialog`);
        if (["investments", "scenarios"].includes(item.key)) {
          await mkdir(resolve("test-results/e2e"), { recursive: true });
          await page.screenshot({
            path: resolve(
              `test-results/e2e/dialog-${item.key}-${display.locale}-${width}.png`,
            ),
          });
        }
        await page.keyboard.press("Escape");
        await ui(dialog).toHaveCount(0);
        await ui(trigger).toBeFocused();
        await ui(page).toHaveURL(`${origin}${path}`);
      });
    });
});

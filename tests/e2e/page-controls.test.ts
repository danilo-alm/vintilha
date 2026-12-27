import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext, Page } from "@playwright/test";
import {
  applyDisplay,
  changeOpening,
  e2e,
  expectNoOverflow,
  setupBrowser,
  signedInContext,
  ui,
} from "./support/harness";
import {
  seedAccount,
  seedEntry,
  seedFinancialSpace,
  type FinancialSpace,
} from "./support/seed";

setupBrowser();

const widths = [320, 390] as const;
let context: BrowserContext;
let space: FinancialSpace;
beforeAll(async () => {
  ({ context } = await signedInContext({ hasTouch: true }));
  space = await seedFinancialSpace(context);
});

async function visit(
  path: string,
  width: number,
  locale: "pt-BR" | "en" = "pt-BR",
) {
  const page = await context.newPage();
  await applyDisplay(context, page, { locale, theme: "light", width });
  await page.goto(`${e2e().origin}${path}`);
  await ui(page.locator("main h1").first()).toBeVisible();
  await ui(page.locator("main [data-page-skeleton]")).toHaveCount(0);
  return page;
}

/** Tops of the items of each level that stand in more than one line. */
const lines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main [data-control]")]
      .filter((control) => control.checkVisibility())
      .map((control) => {
        const items = [...control.querySelectorAll("a, button")].filter(
          (item) => item.checkVisibility(),
        );
        return {
          name: control.getAttribute("data-control"),
          lines: new Set(
            items.map((item) => {
              const box = item.getBoundingClientRect();
              return Math.round((box.top + box.bottom) / 2);
            }),
          ).size,
        };
      }),
  );

/**
 * Floors of controls between the title and the first figure or list: distinct lines of view, period
 * and filter controls that end above it. The area is above the title and the page action beside it.
 */
const floors = (page: Page, content: string) =>
  page.evaluate((selector) => {
    const top = (element: Element) => element.getBoundingClientRect().top;
    const title = document.querySelector("main h1")!;
    const first = [...document.querySelectorAll(`main ${selector}`)].find(
      (element) => element.checkVisibility(),
    )!;
    const controls = [
      ...document.querySelectorAll(
        "main [data-control]:not([data-control=area]), main form, main select, main input",
      ),
    ].filter(
      (element) =>
        element.checkVisibility() &&
        top(element) > top(title) &&
        element.getBoundingClientRect().bottom <= top(first),
    );
    // What shares a line is one floor.
    const rows: { top: number; bottom: number }[] = [];
    for (const control of controls) {
      const box = control.getBoundingClientRect();
      const row = rows.find(
        (item) => box.top < item.bottom && box.bottom > item.top,
      );
      if (row) {
        row.top = Math.min(row.top, box.top);
        row.bottom = Math.max(row.bottom, box.bottom);
      } else rows.push({ top: box.top, bottom: box.bottom });
    }
    return rows.length;
  }, content);

const pages: [
  path: string | (() => string),
  content: string,
  /** Floors on a phone, where the month and the way of budgeting do not share a line. */
  phoneFloors?: number,
][] = [
  ["/app", "[data-anchor-value]"],
  ["/app/transactions", "[data-anchor-value]"],
  ["/app/accounts", "[data-anchor-value]"],
  [() => `/app/accounts/${space.account.id}`, "[data-anchor-value]"],
  ["/app/cards", "[data-anchor-value]"],
  ["/app/planning/budgets", "[data-anchor-value], h2", 2],
  ["/app/planning/budgets/envelopes", "[data-anchor-value]", 2],
  ["/app/planning/agenda", "ol > li"],
  ["/app/planning/agenda?view=calendar", "[role=grid]"],
  ["/app/planning/goals", "[data-anchor-value]"],
  ["/app/planning/projection", "[data-anchor-value]"],
  ["/app/reports", "table"],
  ["/app/notifications", "section h2, [data-slot=empty-state], h2, p"],
  ["/app/organization", "[role=tabpanel]"],
  ["/app/review", "section h2, h2, p"],
];

describe.each(widths)("at %i px", (width) => {
  it.each(pages)(
    "keeps each control in one line and one floor before the content: %s",
    async (path, content, phoneFloors = 1) => {
      const page = await visit(typeof path === "string" ? path : path(), width);
      for (const control of await lines(page))
        expect(control, page.url()).toMatchObject({ lines: 1 });
      expect(await floors(page, content)).toBeLessThanOrEqual(
        width < 640 ? phoneFloors : 1,
      );
      await expectNoOverflow(page);
    },
  );

  it.each(["pt-BR", "en"] as const)(
    "shows the current page of the area, and reaches the last one by keyboard, in %s",
    async (locale) => {
      const page = await visit("/app/planning/projection", width, locale);
      const strip = page.locator("[data-control=area]");
      const inside = () =>
        strip.evaluate((nav) => {
          const box = document.activeElement!.closest("[data-control=area]")
            ? document.activeElement!.getBoundingClientRect()
            : nav.querySelector("[aria-current=page]")!.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1;
        });
      await ui.poll(inside).toBe(true);
      await strip.getByRole("link").first().focus();
      await ui.poll(inside).toBe(true);
      await strip.getByRole("link").last().focus();
      await ui.poll(inside).toBe(true);
    },
  );
});

it.each([
  // The overview has only the round button over the bottom bar.
  "/app/transactions",
  "/app/accounts",
  "/app/cards",
  "/app/organization",
])(
  "keeps the title and the action in one line at 390, for a finger: %s",
  async (path) => {
    const page = await visit(path, 390);
    const title = (await page.locator("main h1").boundingBox())!;
    const action = (await page
      .locator("main .page-actions")
      .getByRole("button")
      .first()
      .boundingBox())!;
    expect(action.height).toBeGreaterThanOrEqual(44);
    expect(action.y).toBeLessThan(title.y + title.height);
  },
);

it.each(widths)(
  "fills the line with the page actions at %i (D-75)",
  async (width) => {
    const page = await visit(
      `/app/investments/assets/${space.asset.id}`,
      width,
    );
    const row = page.locator("main .page-actions").first();
    await ui(row.getByRole("button").nth(1)).toBeVisible();
    // The blank at the right of the last button of each line, in pixels.
    const blanks = await row.evaluate((element) => {
      const end = element.getBoundingClientRect().right;
      const lines = new Map<number, number>();
      for (const button of element.querySelectorAll(
        ':scope > button, :scope > a, :scope > :not(dialog) > [data-slot="button"]',
      )) {
        const box = button.getBoundingClientRect();
        const line = Math.round(box.top);
        lines.set(line, Math.max(lines.get(line) ?? 0, box.right));
      }
      return [...lines.values()].map((right) => Math.round(end - right));
    });
    expect(blanks.length).toBeGreaterThan(0);
    for (const blank of blanks) expect(blank).toBeLessThanOrEqual(1);
  },
);

/** Widths of the pages of the strip, and whether the strip scrolls. */
const strip = (page: Page) =>
  page.locator("[data-control=area]").evaluate((nav) => {
    const scroller = nav.querySelector("[data-area-scroller]")!;
    const items = [...nav.querySelectorAll("a, [role=tab]")];
    return {
      widths: new Set(
        items.map((item) => Math.round(item.getBoundingClientRect().width)),
      ).size,
      // From the first to the last, with the room between them.
      filled: Math.round(
        items.at(-1)!.getBoundingClientRect().right -
          items[0]!.getBoundingClientRect().left,
      ),
      screen: scroller.clientWidth,
      current: items
        .filter((item) =>
          item.matches("[aria-current=page], [aria-selected=true]"),
        )
        .every((item) => {
          const box = item.getBoundingClientRect();
          return box.left >= 0 && box.right <= document.body.clientWidth;
        }),
      scrolls: scroller.scrollWidth > scroller.clientWidth,
      cut: items.some((item) => item.scrollWidth > item.clientWidth),
    };
  });

it.each([
  ["/app/planning/projection", 390, "pt-BR"],
  ["/app/planning/projection", 390, "en"],
  ["/app/planning/projection", 320, "pt-BR"],
  ["/app/planning/projection", 320, "en"],
  ["/app/settings", 390, "pt-BR"],
  ["/app/notifications", 390, "pt-BR"],
  ["/app/reports", 390, "pt-BR"],
  ["/app/organization", 390, "pt-BR"],
] as const)(
  "keeps each page of the area as wide as its name, and the current one in sight: %s at %i, in %s",
  async (path, width, locale) => {
    const page = await visit(path, width, locale);
    const measured = await strip(page);
    expect(measured.cut).toBe(false);
    expect(measured.current).toBe(true);
    // What does not fit is reached by sliding the strip, never the page.
    expect(measured.scrolls).toBe(measured.filled > measured.screen);
    await expectNoOverflow(page);
  },
);

it("keeps each tab as wide as its name on a computer", async () => {
  const page = await visit("/app/planning/agenda", 1440);
  const measured = await strip(page);
  expect(measured.widths).toBeGreaterThan(1);
  expect(measured.filled).toBeLessThan(700);
});

it("chooses a month by its name and keeps it when the way of budgeting changes", async () => {
  const page = await visit("/app/planning/budgets", 390);
  const period = page.getByRole("navigation", { name: "Navegar por mês" });
  await period.getByRole("button").click();
  const picker = page.getByRole("dialog", {
    name: "Escolher outro mês ou ano",
  });
  await picker.getByRole("gridcell", { name: /^mar/iu }).click();
  await ui(page).toHaveURL(/month=\d{4}-03/u);
  await ui(picker).toHaveCount(0);
  await page.getByRole("link", { name: "Envelopes", exact: true }).click();
  await ui(page).toHaveURL(/envelopes\?month=\d{4}-03/u);
  await ui(period.getByRole("button")).toContainText(/março/iu);
});

it("keeps the accounts of the overview when the month changes, without an apply button", async () => {
  const page = await visit("/app", 390);
  await page.getByRole("button", { name: /Todas as contas/u }).click();
  await page
    .getByRole("menuitemcheckbox", { name: space.account.nickname })
    .click();
  await page.keyboard.press("Escape");
  await ui(page).toHaveURL(new RegExp(`accountIds=${space.account.id}`, "u"));
  await page.getByRole("link", { name: /Mês anterior/u }).click();
  await ui(page).toHaveURL(/month=/u);
  await ui(page).toHaveURL(new RegExp(`accountIds=${space.account.id}`, "u"));
});

it("confirms without moving the page", async () => {
  const page = await visit(`/app/accounts/${space.account.id}`, 390);
  const history = page.getByRole("button", {
    name: "Filtrar lançamentos da conta",
  });
  const before = (await history.boundingBox())!.y;
  await changeOpening(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Salvar/u })
    .click();
  await ui(page.getByRole("dialog")).toHaveCount(0);
  await ui(page.locator("[data-toaster] [role=status]")).not.toBeEmpty();
  expect((await history.boundingBox())!.y).toBe(before);
});

it("keeps the confirmation off the values, the bottom bar and the row actions", async () => {
  for (const width of [320, 390, 820, 1440]) {
    const page = await visit(`/app/accounts/${space.account.id}`, width);
    await changeOpening(page);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^Salvar/u })
      .click();
    const notice = page.locator("[data-toaster] > div");
    await ui(notice.getByRole("status")).not.toBeEmpty();
    const covered = await notice.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [...document.querySelectorAll("[id^=entry-value-]")].filter(
        (value) => {
          // The end of every row is what the notice must leave readable, wherever the page is scrolled.
          const { left, right } = value.getBoundingClientRect();
          return right > box.left && left < box.right;
        },
      ).length;
    });
    expect(covered, `${width}`).toBe(0);
    const bar = page.locator("nav.fixed, [class*='fixed'][class*='bottom-0']");
    if (await bar.first().isVisible()) {
      const [above, below] = [
        await notice.boundingBox(),
        await bar.first().boundingBox(),
      ];
      expect(above!.y + above!.height).toBeLessThanOrEqual(below!.y);
    }
    await page.close();
  }
});

it("shows the whole name of the account and the category of a movement on a phone", async () => {
  const account = await seedAccount(context, {
    nickname: "Reserva de emergência",
  });
  await seedEntry(context, account.id, {
    description: "Compra com nome de conta longo",
  });
  const page = await visit(`/app/transactions?accountId=${account.id}`, 390);
  const cut = await page
    .locator("[id^=entry-meta-] span")
    .evaluateAll((spans) =>
      spans
        .filter(
          (span) =>
            !span.classList.contains("sr-only") &&
            span.scrollWidth > span.clientWidth + 1 &&
            getComputedStyle(span).display !== "inline",
        )
        .map((span) => span.textContent),
    );
  expect(cut).toEqual([]);
  await expectNoOverflow(page);
});

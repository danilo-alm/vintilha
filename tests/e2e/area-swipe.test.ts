import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext, CDPSession, Page } from "@playwright/test";
import {
  applyDisplay,
  e2e,
  setupBrowser,
  signedInContext,
  ui,
} from "./support/harness";
import { seedAccount, seedBalance, seedFinancialSpace } from "./support/seed";

setupBrowser();

let context: BrowserContext;
let page: Page;
let finger: CDPSession;
beforeAll(async () => {
  ({ context } = await signedInContext({
    hasTouch: true,
    reducedMotion: "no-preference",
  }));
  await seedFinancialSpace(context);
});
afterEach(() => page?.close());

async function open(path: string, width = 390, owner = context) {
  page = await owner.newPage();
  await applyDisplay(owner, page, { locale: "pt-BR", theme: "light", width });
  await page.goto(`${e2e().origin}${path}`);
  await ready();
  finger = await owner.newCDPSession(page);
}
async function ready() {
  await ui(page.locator("main h1").first()).toBeVisible();
  await ui(
    page.locator(
      "main > [data-page-skeleton], main > :not([data-swipe-neighbour]) [data-page-skeleton]",
    ),
  ).toHaveCount(0);
  await ui(page.locator("main[data-swiping]")).toHaveCount(0);
}
const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
  finger.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: type === "touchEnd" ? [] : [{ x, y }],
  });

/** Drags slowly, so that only the distance decides; without `release`, the finger stays down. */
async function slide(
  from: [x: number, y: number],
  to: [x: number, y: number],
  release = true,
) {
  await touch("touchStart", ...from);
  for (let step = 1; step <= 8; step++) {
    await touch(
      "touchMove",
      from[0] + ((to[0] - from[0]) * step) / 8,
      from[1] + ((to[1] - from[1]) * step) / 8,
    );
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  if (release) await touch("touchEnd");
}
const left = (y = 600): [[number, number], [number, number]] => [
  [330, y],
  [90, y],
];
const right = (y = 600): [[number, number], [number, number]] => [
  [60, y],
  [300, y],
];
const current = () =>
  page.locator(
    "[data-control=area] :is([aria-current=page], [aria-selected=true])",
  );

/** A gesture that must do nothing: neither during it nor after the time a change would take. */
async function stays(name: string) {
  await ui(page.locator("main[data-swiping]")).toHaveCount(0);
  await page.waitForTimeout(400);
  await ui(current()).toHaveText(name, { useInnerText: true });
}

describe("sliding between the pages of an area", () => {
  it("shows the neighbour under the finger, opens it at its top, and goes back", async () => {
    await open("/app/planning/agenda");
    await page.evaluate(() => scrollTo(0, 200));
    await slide(...left(), false);
    const neighbour = page.locator("[data-swipe-neighbour=next]");
    await ui(neighbour.locator("[data-page-skeleton]")).toBeVisible();
    const box = (await neighbour.boundingBox())!;
    // It stands beside the open page, which the finger has moved 240 px.
    expect(Math.round(box.width - box.x)).toBe(240);
    await touch("touchEnd");
    await ui(page).toHaveURL(/\/app\/planning\/budgets$/u);
    await ready();
    await ui(current()).toHaveText("Limites", { useInnerText: true });
    await ui(page.locator("main h1")).toHaveText("Planejamento");
    expect(await page.evaluate(() => scrollY)).toBe(0);

    await slide(...right());
    await ui(page).toHaveURL(/\/app\/planning\/agenda$/u);
    await ready();
    await page.goBack();
    await ui(page).toHaveURL(/\/app\/planning\/budgets$/u);
    await ready();
    await ui(current()).toHaveText("Limites", { useInnerText: true });
  });

  it("comes back when the finger lets go early", async () => {
    await open("/app/planning/budgets");
    await slide([330, 600], [250, 600]);
    await ready();
    await stays("Limites");
  });

  it("resists at the first and at the last, without going around", async () => {
    await open("/app/planning/agenda");
    await slide(...right(), false);
    await ui(page.locator("[data-swipe-neighbour]")).toHaveCount(0);
    expect(
      await page
        .locator("#main")
        .evaluate((main) => main.style.getPropertyValue("--swipe")),
    ).toBe("60px");
    await touch("touchEnd");
    await ready();
    await stays("Agenda");
    await page.goto(`${e2e().origin}/app/planning/projection`);
    await ready();
    // Beside the title, away from the chart.
    const title = (await page.locator("main h1").boundingBox())!;
    await slide(...left(title.y + title.height / 2));
    await ready();
    await stays("Projeção");
  });

  it("leaves the vertical scroll, the strip and the sides of the screen alone", async () => {
    await open("/app/planning/budgets");
    await slide([200, 650], [160, 350]);
    await stays("Limites");
    await slide([5, 600], [280, 600]);
    await stays("Limites");
    const strip = (await page.locator("[data-control=area]").boundingBox())!;
    if (strip.y > 0) await slide(...left(strip.y + strip.height / 2));
    await stays("Limites");
  });

  it("does not change the page over a chart", async () => {
    // The balance ahead needs a known balance.
    const { context: known } = await signedInContext({ hasTouch: true });
    const account = await seedAccount(known);
    await seedBalance(known, account.id, "1000.00");
    await open("/app/planning/projection", 390, known);
    const chart = page.locator("[data-chart-graphic]").first();
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    // There is a page before this one: only the chart keeps the finger.
    await slide(...right(box.y + box.height / 2));
    await stays("Projeção");
  });

  it("does not leave a form with changes", async () => {
    await open("/app/settings");
    const name = page.locator("#profile-name");
    const before = await name.inputValue();
    await name.fill(`${before} teste`);
    const title = (await page.locator("main h1").boundingBox())!;
    await slide(...left(title.y + title.height / 2));
    await stays("Geral");
    await ui(name).toHaveValue(`${before} teste`);
  });

  it("changes the part of Organização, which has no address of its own", async () => {
    await open("/app/organization");
    const title = (await page.locator("main h1").boundingBox())!;
    await slide(...left(title.y + title.height / 2));
    await ready();
    await ui(current()).toContainText("Tags");
  });

  it("changes without movement when the person asks for less of it", async () => {
    await open("/app/planning/agenda");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await slide(...left(), false);
    await ui(page.locator("[data-swipe-neighbour]")).toHaveCount(0);
    await touch("touchEnd");
    await ui(page).toHaveURL(/\/app\/planning\/budgets$/u);
  });

  it("is not there on a computer layout", async () => {
    await open("/app/planning/budgets", 1280);
    await slide([900, 600], [300, 600]);
    await stays("Limites");
  });
});

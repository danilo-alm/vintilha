import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext, Page } from "@playwright/test";
import {
  applyDisplay,
  changeOpening,
  e2e,
  setupBrowser,
  signedInContext,
  ui,
} from "./support/harness";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";

setupBrowser();

let context: BrowserContext;
let account: { id: string };
let page: Page;
beforeAll(async () => {
  ({ context } = await signedInContext({ reducedMotion: "no-preference" }));
  account = await seedAccount(context, { nickname: "Conta sintética" });
  await seedBalance(context, account.id);
  for (const kind of ["income", "expense", "expense"])
    await seedEntry(context, account.id, {
      kind,
      description: `Lançamento ${kind}`,
    });
});

/** Everything that slides, by its left edge at each frame, from now until it is gone. */
const follow = (selector: string) =>
  page.evaluate((selector) => {
    const seen: { x: number; y: number }[] = [];
    Object.assign(window, { seen });
    const frame = () => {
      for (const item of document.querySelectorAll(selector)) {
        const box = item.getBoundingClientRect();
        seen.push({ x: Math.round(box.left), y: Math.round(box.top) });
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, selector);
const seen = () =>
  page.evaluate(
    () => (window as unknown as { seen: { x: number; y: number }[] }).seen,
  );
async function open(path: string, width: number) {
  page = await context.newPage();
  await applyDisplay(context, page, { locale: "pt-BR", theme: "light", width });
  await page.goto(`${e2e().origin}${path}`);
  await ui(page.locator("main h1").first()).toBeVisible();
  await ui(page.locator("[data-page-skeleton]")).toHaveCount(0);
}

describe("the selection slides", () => {
  it("along the views of an account, and the option at rest looks as before", async () => {
    await open(`/app/accounts/${account.id}`, 1440);
    const views = page.locator("[data-control=view]");
    const all = views.getByRole("link").first();
    const look = (index: number) =>
      views
        .getByRole("link")
        .nth(index)
        .evaluate((item) => {
          const style = getComputedStyle(item);
          return [style.backgroundColor, style.boxShadow];
        });
    const [from, before] = [(await all.boundingBox())!, await look(0)];
    await follow("[data-slide]");
    const target = views.getByRole("link").nth(2);
    await target.click();
    await ui(target).toHaveAttribute("aria-current", "page");
    await ui(page.locator("[data-slide]")).toHaveCount(0);
    const path = (await seen()).map(({ x }) => x);
    const to = (await target.boundingBox())!;
    expect(path.length).toBeGreaterThan(3);
    expect(Math.min(...path)).toBeLessThan((from.x + to.x) / 2);
    expect(Math.max(...path)).toBeGreaterThan((from.x + to.x) / 2);
    expect(await look(2)).toEqual(before);
  });

  it("along the pages of an area, whose strip stays on the page", async () => {
    await open("/app/planning", 390);
    const strip = page.locator("[data-control=area]");
    await strip.evaluate((element) => element.setAttribute("data-same", ""));
    await follow("[data-area-mark]");
    await strip.getByRole("link", { name: "Metas" }).click();
    await ui(page.locator("main h1")).toHaveText(/Metas/u);
    await ui(strip.locator("[aria-current=page]")).toHaveText("Metas");
    await ui(strip).toHaveAttribute("data-same", "");
    // The strip may still be sliding to bring the open page into view: both are read together.
    const target = strip.getByRole("link", { name: "Metas" });
    await ui
      .poll(async () =>
        Math.abs((await seen()).at(-1)!.x - (await target.boundingBox())!.x),
      )
      .toBeLessThanOrEqual(1);
    expect(new Set((await seen()).map(({ x }) => x)).size).toBeGreaterThan(4);
  });

  it("down the menu, towards the page that was asked for", async () => {
    await open("/app/accounts", 1440);
    const menu = page.locator("aside nav");
    await follow("aside [data-slide]");
    await menu.getByRole("link", { name: "Relatórios" }).click();
    await ui(menu.getByRole("link", { name: "Relatórios" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await ui(page.locator("aside [data-slide]")).toHaveCount(0);
    const path = (await seen()).map(({ y }) => y);
    expect(new Set(path).size).toBeGreaterThan(3);
    expect(path).toEqual([...path].sort((one, other) => one - other));
  });
});

it("draws the stroke of the eye, while the values are hidden from the first frame", async () => {
  await open(`/app/accounts/${account.id}`, 390);
  const toggle = page.locator("header button[aria-pressed]");
  const offsets = () =>
    toggle
      .locator("svg > .eye-stroke")
      .evaluate((stroke) =>
        parseFloat(getComputedStyle(stroke).strokeDashoffset),
      );
  expect(await offsets()).toBeGreaterThan(1);
  const drawing = await toggle.evaluate(async (button: HTMLButtonElement) => {
    const stroke = button.querySelector("svg > .eye-stroke")!;
    const frames: { offset: number; values: boolean }[] = [];
    button.click();
    for (let index = 0; index < 40; index++) {
      await new Promise((done) => requestAnimationFrame(done));
      frames.push({
        offset: parseFloat(getComputedStyle(stroke).strokeDashoffset),
        values: /R\$/u.test(document.querySelector("main")!.innerText),
      });
    }
    return frames;
  });
  expect(drawing.some(({ values }) => values)).toBe(false);
  expect(
    drawing.filter(({ offset }) => offset > 0.05 && offset < 1).length,
  ).toBeGreaterThan(3);
  expect(drawing.at(-1)!.offset).toBe(0);
  await toggle.click();
  await ui.poll(offsets).toBeGreaterThan(1);
  await ui(page.locator("html[data-revealing]")).toHaveCount(0);
});

it("takes the confirmation away by the way it came, without moving the page", async () => {
  await open(`/app/accounts/${account.id}`, 390);
  await changeOpening(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Salvar/u })
    .click();
  const notice = page.locator("[data-toaster] > div");
  await ui(notice.getByRole("status")).not.toBeEmpty();
  await ui(page.getByRole("dialog")).toHaveCount(0);
  const rest = (await notice.boundingBox())!.y;
  await follow("[data-toaster] > [data-state=closing]");
  await page.getByRole("button", { name: "Fechar aviso" }).click();
  await ui(page.locator("[data-toaster] > div")).toHaveCount(1);
  await ui(page.locator("[data-toaster] [role=status]")).toBeEmpty();
  const path = (await seen()).map(({ y }) => y);
  expect(path.length).toBeGreaterThan(2);
  expect(Math.max(...path)).toBeGreaterThan(rest);
});

it("unrolls a disclosure without cutting what it holds afterwards", async () => {
  await open("/app/reports", 1440);
  const details = page.locator("main details").first();
  // Opened before React takes the page over, it would no longer match what the server sent.
  await ui
    .poll(() =>
      details.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
  await details.locator("summary").first().click();
  await ui(details).toHaveAttribute("open", "");
  await ui
    .poll(() =>
      details.evaluate(
        (element) => getComputedStyle(element, "::details-content").overflow,
      ),
    )
    .toBe("visible");
  const height = () => details.evaluate((element) => element.clientHeight);
  const opened = await height();
  await details.locator("summary").first().click();
  await ui.poll(height).toBeLessThan(opened);
});

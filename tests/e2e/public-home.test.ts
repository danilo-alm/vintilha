import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
import {
  chromium,
  expect as browserExpect,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Theme = "light" | "dark";
type Locale = "pt-BR" | "en";

let browser: Browser;
let origin: string;
let server: ReturnType<typeof spawn>;

const prepare = async (
  context: BrowserContext,
  locale: Locale,
  theme: Theme,
) => {
  await context.addCookies([
    { name: "vintilha-locale", value: locale, url: origin },
    // An untrusted cookie is not proof of authorization.
    {
      name: "better-auth.session_token",
      value: "fictitious-invalid-session",
      url: origin,
    },
  ]);
  await context.addInitScript(
    (value) => localStorage.setItem("vintilha-theme", value),
    theme,
  );
};

/** Scrolling is what triggers lazy loading; screenshots alone do not. */
const loadEveryImage = async (page: Page) => {
  const images = await page.locator("main img:visible").all();
  for (const image of images) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((element: HTMLImageElement) => element.decode());
  }
  return images;
};

beforeAll(async () => {
  // Independent runs must not attach to another test's temporary server.
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const address = probe.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  const port = address.port;
  await new Promise<void>((done, reject) =>
    probe.close((error) => (error ? reject(error) : done())),
  );
  origin = `http://127.0.0.1:${port}`;
  // No database, identity keys, .env or application credentials in this server.
  server = spawn(process.execPath, ["scripts/e2e-server.mjs"], {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: "test",
      PLAYWRIGHT_PORT: String(port),
      VINTILHA_APP_ENABLED: "false",
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: resolve(
        "tests/e2e/support/google-fonts-mock.cjs",
      ),
      VINTILHA_E2E_PRODUCTION: process.env.VINTILHA_E2E_PRODUCTION,
    },
    stdio: "ignore",
  });
  let ready = false;
  for (let attempt = 0; attempt < 90; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) break;
    try {
      if ((await fetch(origin)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((done) => setTimeout(done, 500));
  }
  expect(ready).toBe(true);
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
  });
}, 60000);

afterAll(async () => {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise((done) => server.once("exit", done));
    server.kill("SIGTERM");
    await stopped;
  }
});

describe("the public landing", () => {
  it("is complete, honest and accessible in every language, theme and width", async () => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors: string[] = [];
    const privateRequests: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("request", (request) => {
      if (
        /\/api\/(accounts|ledger|cards|planning|investments|overview)(\/|$)/.test(
          new URL(request.url()).pathname,
        )
      )
        privateRequests.push(request.url());
    });
    await page.goto(origin);
    for (const locale of ["pt-BR", "en"] as const)
      for (const theme of ["light", "dark"] as const)
        for (const width of [360, 390, 768, 1024, 1440]) {
          await context.addCookies([
            { name: "vintilha-locale", value: locale, url: origin },
            {
              name: "better-auth.session_token",
              value: "fictitious-invalid-session",
              url: origin,
            },
          ]);
          await page.evaluate(
            (value) => localStorage.setItem("vintilha-theme", value),
            theme,
          );
          await page.setViewportSize({ width, height: 900 });
          await page.goto(origin);
          await browserExpect(page.locator("html")).toHaveAttribute(
            "lang",
            locale,
          );
          await browserExpect(page.locator("html")).toHaveClass(
            new RegExp(theme),
          );
          if (process.env.VINTILHA_E2E_PRODUCTION === "true") {
            const interLoaded = await page.evaluate(async () => {
              await document.fonts.ready;
              return [...document.fonts].some(
                (font) =>
                  font.family.replaceAll('"', "") === "Inter" &&
                  font.status === "loaded",
              );
            });
            expect(interLoaded).toBe(true);
          }
          await browserExpect(
            page.locator("header [role='img'][aria-label='Vintilha']"),
          ).toHaveCSS("width", "112px");
          const links = page.getByRole("link", {
            name: locale === "en" ? "Sign in" : "Entrar",
            exact: true,
          });
          await browserExpect(links).toHaveCount(3);
          for (const link of await links.all())
            await browserExpect(link).toHaveAttribute("href", "/login");
          await browserExpect(page.locator("#hero-title")).not.toContainText(
            /R\$|\d/,
          );
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
            `${locale}/${theme}/${width}`,
          ).toBe(true);

          // The hero stays free of financial metrics: only the masked overview.
          const hero = page.locator("main > section").first();
          const heroImage = hero.locator("img[alt]:not([alt='']):visible");
          await browserExpect(heroImage).toHaveCount(1);
          await heroImage.evaluate((image: HTMLImageElement) => image.decode());
          await browserExpect(heroImage).toHaveAttribute("loading", "eager");
          await browserExpect(heroImage).toHaveAttribute(
            "fetchpriority",
            "high",
          );
          for (const image of await hero.locator("img").all())
            expect(await image.getAttribute("src")).toContain(
              "overview-private",
            );
          const responsiveSuffix =
            width < 640 ? "-mobile" : width < 1024 ? "-tablet" : "(-1280)?";
          expect(
            decodeURIComponent(
              await heroImage.evaluate(
                (image: HTMLImageElement) => image.currentSrc,
              ),
            ),
          ).toMatch(
            new RegExp(`${locale}-${theme}${responsiveSuffix}\\.webp$`),
          );

          // Every capture is real, loaded, in the page's language and labelled.
          const figures = page.locator("main figure");
          await browserExpect(figures).toHaveCount(8);
          for (const figure of await figures.all())
            await browserExpect(figure.locator("figcaption")).toContainText(
              locale === "en" ? "Synthetic data" : "Dados sintéticos",
            );
          for (const image of await loadEveryImage(page)) {
            expect(
              decodeURIComponent(
                await image.evaluate(
                  (element: HTMLImageElement) => element.currentSrc,
                ),
              ),
            ).toContain(`${locale}-${theme}`);
            expect(
              await image.evaluate(
                (element: HTMLImageElement) => element.naturalWidth,
              ),
            ).toBeGreaterThan(0);
          }

          // Native disclosure remains usable by keyboard and exposes honest answers.
          const questions = page.locator("details summary");
          expect(await questions.count()).toBeGreaterThanOrEqual(8);
          await questions.first().focus();
          await page.keyboard.press("Enter");
          await browserExpect(page.locator("details").first()).toHaveAttribute(
            "open",
            "",
          );
          await page.keyboard.press("Enter");
          await page.keyboard.press("Space");
          await browserExpect(page.locator("details").first()).toHaveAttribute(
            "open",
            "",
          );
          await page.keyboard.press("Space");
          for (const question of await questions.all()) await question.click();
          expect(
            (
              await new AxeBuilder({ page })
                .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
                .analyze()
            ).violations,
          ).toEqual([]);
          if ([390, 768, 1440].includes(width)) {
            for (const question of await questions.all())
              await question.click();
            await page.evaluate(() =>
              window.scrollTo({ top: 0, behavior: "instant" }),
            );
            await mkdir(resolve("test-results"), { recursive: true });
            await page.screenshot({
              path: resolve(
                `test-results/landing-${locale}-${theme}-${width}.png`,
              ),
              fullPage: true,
              animations: "disabled",
            });
          }
        }
    expect(privateRequests).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  }, 240000);

  // Regression: captures once shipped at 1x and through the optimizer, so every
  // Retina screen stretched them. Measures what the browser really chose.
  it.each([360, 390, 639, 640, 768, 1023, 1024, 1199, 1200, 1304, 1440, 1920])(
    "keeps every image sharp on a 2x screen at %i px",
    async (width) => {
      // A fresh context: a cached larger file would hide a wrong `sizes`.
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      const images = await loadEveryImage(page);
      expect(images.length).toBeGreaterThanOrEqual(8);
      for (const image of images) {
        // `naturalWidth` is density-corrected for `w` candidates, so it reads
        // close to the rendered width even for a blurry file: decode the bytes.
        const { source, natural, rendered } = await image.evaluate(
          async (element: HTMLImageElement) => {
            const file = await fetch(element.currentSrc);
            const bitmap = await createImageBitmap(await file.blob());
            return {
              source: element.currentSrc,
              natural: bitmap.width,
              rendered: element.getBoundingClientRect().width,
            };
          },
        );
        expect(source).not.toContain("/_next/image");
        expect(natural).toBeGreaterThan(0);
        expect(
          natural / rendered,
          `${source} at ${width} px`,
        ).toBeGreaterThanOrEqual(1.9);
      }
      await context.close();
    },
    60000,
  );

  it("reveals captures once on scroll, and never animates the copy", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    const pending = page.locator("[data-reveal='pending']");
    await browserExpect(pending.first()).toBeAttached();
    expect(await pending.count()).toBeGreaterThan(5);

    // Copy reads at once: nothing textual sits inside an animated element.
    await browserExpect(
      page.locator(
        "[data-reveal] :is(h1, h2, h3, p, figcaption), :is(h1, h2, h3, p, figcaption):has([data-reveal])",
      ),
    ).toHaveCount(0);
    for (const text of await page.locator("main :is(h1, h2, h3, p)").all())
      await browserExpect(text).toHaveCSS("opacity", "1");
    // Neither the headline nor the hero window waits for the observer.
    await browserExpect(
      page.locator("main > section").first().locator("[data-reveal]"),
    ).toHaveCount(0);

    const items = await page.locator("[data-reveal]:visible").all();
    expect(items.length).toBeGreaterThan(5);
    for (const item of items) {
      await item.scrollIntoViewIfNeeded();
      await browserExpect(item).toHaveAttribute("data-reveal", "done");
      await browserExpect(item).toHaveCSS("opacity", "1");
      await browserExpect(item).toHaveCSS("transform", "none");
      // The trail's line is what animates inside its observed box.
      await browserExpect
        .poll(() =>
          item.evaluate(
            (element) => getComputedStyle(element, "::before").transform,
          ),
        )
        .toMatch(/none|matrix\(1, 0, 0, 1, 0, 0\)/u);
    }
    await browserExpect(pending).toHaveCount(0);

    // Going back up and down does not replay it.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.evaluate(() =>
      window.scrollTo({ top: 3000, behavior: "instant" }),
    );
    await browserExpect(pending).toHaveCount(0);
    for (const item of items)
      await browserExpect(item).toHaveAttribute("data-reveal", "done");
    await context.close();
  }, 60000);

  it("suppresses motion for reduced preference, even mid-visit", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await prepare(context, "en", "dark");
    const page = await context.newPage();
    await page.goto(origin);
    const pending = page.locator("[data-reveal='pending']");
    await browserExpect(pending.first()).toBeAttached();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await browserExpect(pending).toHaveCount(0);
    for (const item of await page.locator("[data-reveal]:visible").all()) {
      await browserExpect(item).toHaveAttribute("data-reveal", "static");
      await browserExpect(item).toHaveCSS("opacity", "1");
      await browserExpect(item).toHaveCSS("transform", "none");
    }
    await page.goto(origin);
    for (const item of await page.locator("[data-reveal]:visible").all())
      await browserExpect(item).toHaveAttribute("data-reveal", "static");
    await browserExpect(pending).toHaveCount(0);
    await context.close();
  }, 60000);

  it("keeps everything readable and usable without JavaScript", async () => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    await browserExpect(page.locator("h1")).toBeVisible();
    for (const item of await page.locator("[data-reveal]").all())
      await browserExpect(item).toHaveCSS("opacity", "1");
    await page.locator("details summary").first().click();
    await browserExpect(page.locator("details").first()).toHaveAttribute(
      "open",
      "",
    );
    await browserExpect(
      page.getByRole("link", { name: "Entrar", exact: true }).first(),
    ).toHaveAttribute("href", "/login");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await context.close();
  }, 60000);

  it("keeps sections clear of the fixed header when following a link", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    const header = page.locator("header");
    for (const [name, id] of [
      ["Como funciona", "como-funciona"],
      ["Segurança", "seguranca"],
      ["Dúvidas", "duvidas"],
    ] as const) {
      await page
        .getByRole("navigation")
        .getByRole("link", { name, exact: true })
        .click();
      await browserExpect(page).toHaveURL(new RegExp(`#${id}$`));
      await browserExpect
        .poll(async () => {
          const section = await page.locator(`#${id}`).boundingBox();
          const bar = await header.boundingBox();
          return section!.y >= bar!.y + bar!.height - 1;
        })
        .toBe(true);
      // The way in stays on screen after scrolling away from the hero.
      await browserExpect(
        header.getByRole("link", { name: "Entrar" }),
      ).toBeInViewport();
    }
    await context.close();
  }, 60000);

  it("keeps the short feature titles beside their icons on phones", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    const features = page.locator("main ul:has(> li > h3 + p) > li");
    await browserExpect(features).toHaveCount(6);
    for (const feature of await features.all()) {
      const icon = (await feature.locator("svg").boundingBox())!;
      const title = (await feature.locator("h3").boundingBox())!;
      const description = (await feature.locator("p").boundingBox())!;
      expect(title.x).toBeGreaterThan(icon.x + icon.width);
      expect(title.y).toBeLessThan(icon.y + icon.height);
      expect(icon.y).toBeLessThan(title.y + title.height);
      // The description still reads below, aligned with the title.
      expect(description.y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(description.x).toBeCloseTo(title.x, 0);
    }
    await features
      .first()
      .locator("..")
      .screenshot({
        path: resolve("test-results/landing-extras-390.png"),
      });
    await context.close();
  }, 60000);

  it("offers working language and theme menus, and leads to sign-in", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await prepare(context, "en", "dark");
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole("button", { name: /^Language/ }).click();
    await page
      .getByRole("menuitemradio", { name: "Português (Brasil)", exact: true })
      .click();
    await browserExpect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await browserExpect(page.locator("#hero-title")).toContainText("achismo");
    await page.getByRole("button", { name: "Tema", exact: true }).click();
    await page
      .getByRole("menuitemradio", { name: "Claro", exact: true })
      .click();
    await browserExpect(page.locator("html")).toHaveClass(/light/);
    await page
      .getByRole("link", { name: "Entrar", exact: true })
      .first()
      .click();
    await browserExpect(page).toHaveURL(/\/login$/);
    await browserExpect(
      page.getByLabel("E-mail", { exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  }, 60000);
});

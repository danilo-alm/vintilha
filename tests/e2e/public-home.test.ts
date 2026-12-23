import { spawn } from "node:child_process";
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
      REGISTRATION: "open",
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

const questions = {
  "pt-BR": [
    "Quanto do próximo mês já está comprometido?",
    "Estou gastando mais que o normal?",
    "O orçamento ainda aguenta?",
    "Quanto falta para a meta?",
    "O patrimônio está crescendo?",
  ],
};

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
        for (const width of [320, 390, 768, 1024, 1440]) {
          const en = locale === "en";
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
          await page.setViewportSize({ width, height: 844 });
          await page.goto(origin);
          await browserExpect(page.locator("html")).toHaveAttribute(
            "lang",
            locale,
          );
          await browserExpect(page.locator("html")).toHaveClass(
            new RegExp(theme),
          );
          if (process.env.VINTILHA_E2E_PRODUCTION === "true")
            expect(
              await page.evaluate(async () => {
                await document.fonts.ready;
                return [...document.fonts].some(
                  (font) =>
                    font.family.includes("IBM Plex Sans") &&
                    font.status === "loaded",
                );
              }),
            ).toBe(true);
          await browserExpect(
            page.locator("header [role='img'][aria-label='Vintilha']"),
          ).toHaveCSS("width", "112px");
          // Sign-up is what the page asks for; signing in stays at hand.
          const signUp = page.getByRole("link", {
            name: en ? "Create account" : "Criar conta",
            exact: true,
          });
          // The narrowest phones keep signing in on the bar and leave this to the opening.
          await browserExpect(signUp).toHaveCount(width < 368 ? 2 : 3);
          for (const link of await signUp.all())
            await browserExpect(link).toHaveAttribute("href", "/register");
          await browserExpect(
            page.locator("main > section").first().getByRole("link").first(),
          ).toBeInViewport({ ratio: 1 });
          await browserExpect(
            page
              .getByRole("banner")
              .getByRole("link", { name: en ? "Sign in" : "Entrar" }),
          ).toHaveAttribute("href", "/login");
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
            `${locale}/${theme}/${width}`,
          ).toBe(true);
          // No amount of a sum breaks across lines, even on the narrowest phone.
          for (const amount of await page
            .locator("main [data-amount]:visible")
            .all())
            expect(
              await amount.evaluate(
                (element) =>
                  new Set(
                    [...element.getClientRects()].map((box) =>
                      Math.round(box.top),
                    ),
                  ).size,
              ),
            ).toBe(1);
          // Nor does a label: each line of a sum, and each entry, reads in one row, uncut.
          for (const line of await page.locator("main dl > div").all())
            expect(
              await line.evaluate((element) => {
                const [label, value] = [...element.children].map((child) => {
                  const range = document.createRange();
                  range.selectNodeContents(child);
                  return range.getBoundingClientRect();
                });
                return (
                  label!.right <= value!.left &&
                  label!.top < value!.bottom &&
                  value!.top < label!.bottom &&
                  label!.height < 32
                );
              }),
              `${locale}/${width}: ${await line.textContent()}`,
            ).toBe(true);
          for (const text of await page
            .locator("section li .truncate:visible")
            .all())
            expect(
              await text.evaluate(
                (element) => element.scrollWidth <= element.clientWidth,
              ),
              `${locale}/${width}: ${await text.textContent()}`,
            ).toBe(true);

          // Every capture is loaded, in the page's language and theme, and describes its figures.
          const images = await loadEveryImage(page);
          expect(images).toHaveLength(width >= 1024 ? 2 : 6);
          for (const image of images) {
            expect(
              await image.evaluate(
                (element: HTMLImageElement) => element.currentSrc,
              ),
            ).toMatch(
              new RegExp(
                `${locale}-${theme}-${width < 640 ? "phone" : "wide"}\\.webp$`,
              ),
            );
            await browserExpect(image).toHaveAttribute("alt", /R\$\s?\d/u);
          }

          // Native disclosure remains usable by keyboard and exposes honest answers.
          const doubts = page.locator("details summary");
          await browserExpect(doubts).toHaveCount(7);
          await doubts.first().focus();
          for (const [key, open] of [
            ["Enter", true],
            ["Enter", false],
            ["Space", true],
            ["Space", false],
          ] as const) {
            await page.keyboard.press(key);
            await browserExpect(
              page.locator("details").first(),
            ).toHaveJSProperty("open", open);
          }
          for (const doubt of await doubts.all()) await doubt.click();
          expect(
            (
              await new AxeBuilder({ page })
                .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
                .analyze()
            ).violations,
          ).toEqual([]);
        }
    expect(privateRequests).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  }, 240000);

  it("anchors the page in night blue, apart from the paper in both themes", async () => {
    for (const theme of ["light", "dark"] as const) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", theme);
      const page = await context.newPage();
      await page.goto(origin);
      const night = theme === "light" ? "rgb(11, 18, 34)" : "rgb(6, 10, 18)";
      for (const band of [
        page.getByRole("banner"),
        page.getByRole("region", { name: /na ponta do lápis/u }),
        page.getByRole("region", { name: /fatura não conta duas vezes/u }),
        page.getByRole("region", { name: /Comece por uma conta/u }),
        page.getByRole("contentinfo"),
      ])
        await browserExpect(band).toHaveCSS("background-color", night);
      await browserExpect(page.locator("body")).not.toHaveCSS(
        "background-color",
        night,
      );
      await context.close();
    }
  }, 60000);

  it("keeps touch targets comfortable on a phone", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    for (const target of await page
      .locator(
        // Next's own development button also floats over the page.
        ":is(a:not([href='#main']), button, summary):visible:not(nextjs-portal *)",
      )
      .all()) {
      const box = (await target.boundingBox())!;
      const name = await target.evaluate(
        (element) => element.getAttribute("aria-label") ?? element.textContent,
      );
      expect(box.height, name!).toBeGreaterThanOrEqual(44);
      expect(box.width, name!).toBeGreaterThanOrEqual(44);
    }
    await context.close();
  }, 60000);

  // Regression: captures once shipped at 1x, so every Retina screen stretched them.
  it.each([320, 390, 639, 640, 768, 1023, 1024, 1440, 1920])(
    "keeps every image sharp on a 2x screen at %i px",
    async (width) => {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      for (const image of await loadEveryImage(page)) {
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
        expect(
          natural / rendered,
          `${source} at ${width} px`,
        ).toBeGreaterThanOrEqual(1.9);
      }
      await context.close();
    },
    60000,
  );

  it("moves nothing after the first paint", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.addInitScript(() => {
      const state = window as unknown as { shift: number };
      state.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!entry.hadRecentInput) state.shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(origin);
    await loadEveryImage(page);
    expect(
      await page.evaluate(() => (window as unknown as { shift: number }).shift),
    ).toBeLessThan(0.02);
    await context.close();
  }, 60000);

  it("closes the opening sum once, and stands still when motion is unwanted", async () => {
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion,
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      const total = page.locator("main dl > div").nth(4);
      await browserExpect(total).toContainText("110.892,57");
      const names = await total.evaluate((element) => [
        getComputedStyle(element).animationName,
        getComputedStyle(element).animationIterationCount,
      ]);
      expect(names[1]).toBe("1");
      if (reducedMotion === "reduce") expect(names[0]).toBe("none");
      else expect(names[0]).not.toBe("none");
      await browserExpect(total).toHaveCSS("opacity", "1");
      await browserExpect(total).toHaveCSS("transform", "none");
      await context.close();
    }
  }, 60000);

  it("shows one screen at a time beside the questions, by mouse and keyboard", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    const section = page.locator("section", {
      has: page.locator("#questions-title"),
    });
    const image = section.locator("img:visible");
    const seen = new Set<string | null>();
    for (const [index, name] of questions["pt-BR"].entries()) {
      const button = section.getByRole("button", { name });
      if (index % 2) await button.click();
      else {
        await button.focus();
        await page.keyboard.press("Enter");
      }
      await browserExpect(button).toHaveAttribute("aria-pressed", "true");
      await browserExpect(image).toHaveCount(1);
      seen.add(await image.getAttribute("src"));
    }
    expect(seen.size).toBe(5);
    // On a phone every screen follows its question, with nothing left to press.
    await page.setViewportSize({ width: 390, height: 844 });
    await browserExpect(image).toHaveCount(5);
    await browserExpect(section.getByRole("button")).toHaveCount(0);
    await context.close();
  }, 60000);

  it("ends the trail exactly at the entry it points to", async () => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      const section = page.locator("section", {
        has: page.locator("#origin-title"),
      });
      const dot = (await section
        .locator("[aria-hidden] > span.rounded-full:visible")
        .boundingBox())!;
      const row = (await section
        .getByRole("listitem")
        .filter({ hasText: "293,58" })
        .boundingBox())!;
      expect(
        Math.abs(dot.y + dot.height / 2 - (row.y + row.height / 2)),
        `${width}`,
      ).toBeLessThanOrEqual(2);
      expect(dot.x + dot.width, `${width}`).toBeLessThanOrEqual(row.x + 6);
      await context.close();
    }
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
    for (const name of questions["pt-BR"])
      await browserExpect(page.getByRole("heading", { name })).toBeVisible();
    await page.locator("details summary").first().click();
    await browserExpect(page.locator("details").first()).toHaveAttribute(
      "open",
      "",
    );
    await browserExpect(
      page.getByRole("link", { name: "Criar conta", exact: true }).first(),
    ).toHaveAttribute("href", "/register");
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
      ["Proteção", "seguranca"],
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
      // The way in stays on screen after scrolling away from the opening.
      await browserExpect(
        header.getByRole("link", { name: "Criar conta" }),
      ).toBeInViewport();
    }
    await context.close();
  }, 60000);

  it("offers working language and theme menus, also from the end of a phone's page", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await prepare(context, "en", "dark");
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin);
    await page
      .getByRole("banner")
      .getByRole("button", { name: /^Language/ })
      .click();
    await page
      .getByRole("menuitemradio", { name: "Português (Brasil)", exact: true })
      .click();
    await browserExpect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await browserExpect(page.locator("#hero-title")).toContainText(
      "na ponta do lápis",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    // Loaded on the phone, not resized: the crops keep their space from the start.
    await page.reload();
    const height = await page.evaluate(() => document.body.scrollHeight);
    await page
      .getByRole("contentinfo")
      .getByRole("button", { name: "Tema e contraste", exact: true })
      .click();
    const light = page.getByRole("menuitemradio", {
      name: "Claro",
      exact: true,
    });
    await browserExpect(light).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.body.scrollHeight)).toBe(height);
    await light.click();
    await browserExpect(page.locator("html")).toHaveClass(/light/);
    await page
      .getByRole("banner")
      .getByRole("link", { name: "Entrar", exact: true })
      .click();
    await browserExpect(page).toHaveURL(/\/login$/);
    await browserExpect(
      page.getByLabel("E-mail", { exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  }, 60000);
});

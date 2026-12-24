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
    "Quanto vai sobrar depois de pagar tudo?",
    "Quanto já devo nos cartões?",
    "Em que gastei mais do que devia?",
    "Quanto guardar por mês para a viagem?",
    "Meus investimentos estão crescendo?",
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
          ).toHaveCSS("width", "138px");
          // Sign-up is what the page asks for; signing in stays at hand.
          const signUp = page.getByRole("link", {
            name: en ? "Create account" : "Criar conta",
            exact: true,
          });
          // Phones keep signing in on the bar and leave this to the opening.
          await browserExpect(signUp).toHaveCount(width < 640 ? 2 : 3);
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
          // The opening shows the application itself, before any scrolling.
          await browserExpect(
            page.locator("main img:visible").first(),
          ).toBeInViewport();
          // Every capture is loaded, in the page's language and theme, and described.
          const images = await loadEveryImage(page);
          expect(images).toHaveLength(width >= 1024 ? 9 : 7);
          for (const image of images) {
            expect(
              await image.evaluate(
                (element: HTMLImageElement) => element.currentSrc,
              ),
            ).toMatch(new RegExp(`${locale}-${theme}-(wide|phone)\\.webp$`));
            await browserExpect(image).toHaveAttribute("alt", /.{40}/u);
          }
          await page.evaluate(() => scrollTo(0, 0));

          // Native disclosure remains usable by keyboard and exposes honest answers.
          const doubts = page.locator("details summary");
          await browserExpect(doubts).toHaveCount(6);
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
      const band = theme === "light" ? "rgb(22, 38, 74)" : night;
      for (const [part, color] of [
        [page.getByRole("banner"), band],
        [page.getByRole("region", { name: /uma tela só/u }), band],
        [page.getByRole("region", { name: /Cabe inteiro no celular/u }), band],
        [page.getByRole("region", { name: /Comece com uma conta/u }), night],
        [page.getByRole("contentinfo"), night],
      ] as const)
        await browserExpect(part).toHaveCSS("background-color", color);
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

  it.each([
    [390, 844],
    [1440, 900],
  ])(
    "moves nothing after the first paint at %i px",
    async (width, height) => {
      const context = await browser.newContext({ viewport: { width, height } });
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
        await page.evaluate(
          () => (window as unknown as { shift: number }).shift,
        ),
      ).toBeLessThan(0.02);
      await context.close();
    },
    60000,
  );

  it("raises the opening once, and stands still when motion is unwanted", async () => {
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion,
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      const app = page
        .locator("#main img[src*='overview']:visible")
        .locator("..");
      const [name, count] = await app.evaluate((element) => [
        getComputedStyle(element).animationName,
        getComputedStyle(element).animationIterationCount,
      ]);
      expect(count).toBe("1");
      if (reducedMotion === "reduce") expect(name).toBe("none");
      else expect(name).not.toBe("none");
      await browserExpect(app).toHaveCSS("opacity", "1");
      await browserExpect(app).toHaveCSS("transform", "none");
      await context.close();
    }
  }, 60000);

  it("downloads only the images of the visitor's theme and layout", async () => {
    for (const [width, first, last] of [
      [1440, "overview-pt-BR-dark-wide", "savings-pt-BR-dark-phone"],
      [390, "home-pt-BR-dark-phone", "days-pt-BR-dark-phone"],
    ] as const) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "dark");
      const page = await context.newPage();
      const files: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/product/")) files.push(pathname);
      });
      await page.goto(origin);
      await loadEveryImage(page);
      expect(files[0]).toContain(first);
      expect(files.join()).toContain(last);
      expect(files.filter((file) => file.includes("light"))).toEqual([]);
      expect(files).toHaveLength(width >= 1024 ? 9 : 7);
      await context.close();
    }
  }, 60000);

  it("answers each question with its screen, by mouse and keyboard, in both layouts", async () => {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      const section = page.locator("#telas");
      const image = section.locator("img:visible");
      const seen = new Set<string | null>();
      for (const [index, name] of questions["pt-BR"].entries()) {
        const button = section.getByRole("button", { name });
        if (index % 2) await button.click();
        else {
          await button.focus();
          await page.keyboard.press("Enter");
        }
        await browserExpect(button).toHaveAttribute("aria-expanded", "true");
        await browserExpect(image).toHaveCount(1);
        const answer = (await image.boundingBox())!;
        const asked = (await button.boundingBox())!;
        // Beside the list where there is room, and right below its question on a phone.
        if (width >= 1024)
          expect(answer.x).toBeGreaterThan(asked.x + asked.width);
        else expect(answer.y).toBeGreaterThan(asked.y + asked.height);
        seen.add(await image.getAttribute("src"));
      }
      expect(seen.size).toBe(5);
      await context.close();
    }
  }, 60000);

  it("slides the phones of the opening sideways, by keyboard too", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    const row = page.getByRole("group", {
      name: "Telas do Vintilha no celular",
    });
    await row.focus();
    await page.keyboard.press("ArrowRight");
    await browserExpect
      .poll(() => row.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await context.close();
  }, 60000);

  it("fits text at twice the size without scrolling sideways", async () => {
    for (const width of [390, 768, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await prepare(context, "pt-BR", "light");
      const page = await context.newPage();
      await page.goto(origin);
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${width}`,
      ).toBe(true);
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
    // Every answer follows its question, since nothing can open the others.
    await browserExpect(page.locator("#telas img:visible")).toHaveCount(5);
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

  it("leads from the opening to the screens and to the questions", async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await prepare(context, "pt-BR", "light");
    const page = await context.newPage();
    await page.goto(origin);
    for (const [name, id] of [
      ["Telas do app", "telas"],
      ["Dúvidas", "duvidas"],
      ["Ver mais telas", "telas"],
    ] as const) {
      await page.getByRole("link", { name, exact: true }).click();
      await browserExpect(page).toHaveURL(new RegExp(`#${id}$`));
      await browserExpect(page.locator(`#${id} h2`)).toBeInViewport();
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
      "em uma tela só",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    // Loaded on the phone, not resized: the crops keep their space from the start.
    await page.reload();
    // The development badge of Next sits on this corner of the page.
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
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
    // The development server may still be compiling the page.
    await browserExpect(page).toHaveURL(/\/login$/, { timeout: 15000 });
    await browserExpect(
      page.getByLabel("E-mail", { exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  }, 60000);
});

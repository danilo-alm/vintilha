import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  expectNoOverflow,
  openContext,
  setupBrowser,
  ui,
  type Display,
} from "./support/harness";

setupBrowser();

const displays: Display[] = [
  { locale: "pt-BR", theme: "light", width: 320 },
  { locale: "en", theme: "dark", width: 390 },
  { locale: "pt-BR", theme: "dark", width: 768 },
  { locale: "en", theme: "light", width: 1440 },
];

const screens = [
  {
    path: "/login",
    title: { "pt-BR": "Entrar no Vintilha", en: "Sign in to Vintilha" },
    submit: { "pt-BR": "Entrar", en: "Sign in" },
  },
  {
    path: "/register",
    title: { "pt-BR": "Criar sua conta", en: "Create your account" },
    submit: { "pt-BR": "Criar conta", en: "Create account" },
  },
] as const;

describe("signing in and signing up", () => {
  it.each(
    screens.flatMap((screen) =>
      displays.map(
        (display) =>
          [`${screen.path} ${displayName(display)}`, screen, display] as const,
      ),
    ),
  )("keeps the form first and accessible (%s)", async (_, screen, display) => {
    const context = await openContext();
    const page = await context.newPage();
    await applyDisplay(context, page, display);
    await page.goto(`${e2e().origin}${screen.path}`);
    await ui(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toHaveText(screen.title[display.locale]);
    const submit = page.getByRole("button", {
      name: screen.submit[display.locale],
      exact: true,
    });
    await ui(submit).toBeInViewport({ ratio: 1 });
    await ui(page.locator("header [role='img']")).toHaveCSS("width", "138px");
    await expectNoOverflow(page);
    // The context beside the form must not make the page scroll.
    if (screen.path === "/login")
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= window.innerHeight,
        ),
      ).toBe(true);
    await expectAccessible(page);
    await mkdir(resolve("test-results"), { recursive: true });
    await page.screenshot({
      path: resolve(
        `test-results${screen.path}-${display.locale}-${display.theme}-${display.width}.png`,
      ),
    });
  });

  it("keeps the logo and the form in place from one page to the next", async () => {
    const context = await openContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const place = async (path: string) => {
      await page.goto(`${e2e().origin}${path}`);
      const logo = await page.locator("header [role='img']").boundingBox();
      const title = await page.locator("h1").boundingBox();
      return { logo, x: title!.x, y: title!.y };
    };
    const login = await place("/login");
    expect(await place("/register")).toEqual(login);
    expect(login.x).toBe(login.logo!.x);
    expect((await place("/")).logo).toEqual(login.logo);
  });

  it("keeps the context beside the form for wide screens only", async () => {
    const context = await openContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const panel = page.getByRole("complementary");
    for (const [path, text] of [
      ["/register", "Registre uma conta e o saldo de hoje."],
      ["/login", "Patrimônio"],
    ] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${e2e().origin}${path}`);
      await ui(panel).toBeHidden();
      await page.setViewportSize({ width: 1440, height: 900 });
      await ui(panel).toBeVisible();
      await ui(panel).toContainText(text);
    }
    // How the data is protected is a link away, without technical limits here.
    await ui(panel).not.toContainText(/servidor/iu);
    await panel.getByRole("link", { name: /protegemos/u }).click();
    await ui(page).toHaveURL(/#duvidas$/u);
    await ui(page.locator("#doubts-title")).toBeInViewport();
  });

  it("takes the brand back to the public page", async () => {
    const context = await openContext();
    const page = await context.newPage();
    await page.goto(`${e2e().origin}/login`);
    await page.getByRole("link", { name: "Vintilha", exact: true }).click();
    await ui(page.locator("#hero-title")).toBeVisible();
  });

  it("confirms a changed password without moving the form off screen", async () => {
    const context = await openContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto(`${e2e().origin}/login?passwordChanged=1`);
    await ui(page.getByRole("main").getByRole("status").first()).toContainText(
      "Senha alterada",
    );
    await ui(page.getByRole("button", { name: "Entrar" })).toBeInViewport();
  });
});

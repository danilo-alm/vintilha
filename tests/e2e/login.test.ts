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

const displays: Display[] = (["pt-BR", "en"] as const).flatMap((locale) =>
  (["light", "dark"] as const).flatMap((theme) =>
    [320, 390, 768, 1024, 1440].map((width) => ({ locale, theme, width })),
  ),
);

describe("the sign-in screen", () => {
  it.each(displays.map((display) => [displayName(display), display] as const))(
    "keeps the form first and accessible (%s)",
    async (_, display) => {
      const context = await openContext();
      const page = await context.newPage();
      await applyDisplay(context, page, display);
      await page.goto(`${e2e().origin}/login`);
      const signIn = display.locale === "en" ? "Sign in" : "Entrar";
      await ui(
        page.getByRole("main").getByRole("heading", { level: 1 }),
      ).toContainText(signIn);
      const submit = page.getByRole("button", { name: signIn, exact: true });
      await ui(submit).toBeInViewport();
      await ui(page.locator("header [role='img']")).toHaveCSS("width", "112px");
      await expectNoOverflow(page);
      // The capture beside the form is cropped; it must not make the page scroll.
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= window.innerHeight,
        ),
      ).toBe(true);
      await expectAccessible(page);
      await mkdir(resolve("test-results"), { recursive: true });
      await page.screenshot({
        path: resolve(
          `test-results/login-${display.locale}-${display.theme}-${display.width}.png`,
        ),
      });
    },
  );

  it("does not download the product capture on a phone", async () => {
    const context = await openContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const captures: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/product/")) captures.push(request.url());
    });
    await page.goto(`${e2e().origin}/login`, { waitUntil: "networkidle" });
    expect(captures).toEqual([]);
    await ui(page.getByRole("complementary")).toBeHidden();
  });

  it.each([1024, 1440, 1920])(
    "shows a sharp, labelled, masked capture on a 2x screen at %i px",
    async (width) => {
      const context = await openContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      await page.goto(`${e2e().origin}/login`);
      const panel = page.getByRole("complementary");
      await ui(panel).toContainText("Dados sintéticos");
      const image = panel.locator("img:visible");
      await ui(image).toHaveAttribute("src", /overview-private/u);
      const { source, natural, rendered } = await image.evaluate(
        async (element: HTMLImageElement) => {
          await element.decode();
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
      expect(natural / rendered, source).toBeGreaterThanOrEqual(1.9);
    },
  );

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

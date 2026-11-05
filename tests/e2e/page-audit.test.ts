import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  expectNoOverflow,
  openContext,
  signedInContext,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";
import { pageRoutes } from "./support/routes";
import {
  pageUrls,
  seedFinancialSpace,
  type FinancialSpace,
} from "./support/seed";

setupBrowser();

const privateRoutes = pageRoutes().filter((route) => route.startsWith("/app"));
/** Pages audited elsewhere, or that only redirect. Each one here is a decision. */
const auditedElsewhere = new Set([
  "/", // public-home.test.ts
  "/access", // Redirects to the person's destination.
  "/admin", // administration.test.ts
  "/admin/audit", // administration.test.ts
  "/admin/email", // administration.test.ts
  "/admin/integrations", // administration.test.ts
  "/admin/operations", // administration.test.ts
  "/admin/security", // administration.test.ts
  "/admin/users", // administration.test.ts
  "/admin/users/[id]", // administration.test.ts
  "/change-password", // administration.test.ts
]);
const publicRoutes = pageRoutes().filter(
  (route) => !route.startsWith("/app") && !auditedElsewhere.has(route),
);

async function audit(context: BrowserContext, display: Display, url: string) {
  const page = await context.newPage();
  await applyDisplay(context, page, display);
  const response = await page.goto(`${e2e().origin}${url}`);
  expect(response?.status(), `${url} answered`).toBe(200);
  if (url.startsWith("/app")) await ui(page).not.toHaveURL(/\/login$/u);
  await ui(page.locator("h1").first()).toBeVisible();
  await ui(page.locator("html")).toHaveAttribute("lang", display.locale);
  await ui(page.locator("html")).toHaveClass(new RegExp(display.theme, "u"));
  await expectNoOverflow(page, url);
  await expectAccessible(page, url);
}

describe("every private page with data", () => {
  let context: BrowserContext;
  let urls: Record<string, string[]>;
  let space: FinancialSpace;
  beforeAll(async () => {
    ({ context } = await signedInContext());
    space = await seedFinancialSpace(context);
    urls = pageUrls(space);
  });
  // A new page fails here until it joins the audit.
  it("has an address for each declared page", () => {
    expect(Object.keys(urls).sort()).toEqual(privateRoutes);
  });
  for (const display of [
    { locale: "en", theme: "dark", width: 1440 },
    { locale: "pt-BR", theme: "light", width: 360 },
  ] as const)
    describe(displayName(display), () => {
      it.each(privateRoutes)("%s", async (route) => {
        for (const url of urls[route]!) await audit(context, display, url);
      });
    });
});

describe("every collection page while empty", () => {
  let context: BrowserContext;
  beforeAll(async () => {
    ({ context } = await signedInContext());
  });
  const display = { locale: "en", theme: "light", width: 768 } as const;
  it.each(privateRoutes.filter((route) => !route.includes("[")))(
    `%s (${displayName(display)})`,
    async (route) => {
      await audit(context, display, route);
    },
  );
});

describe("public pages", () => {
  it.each(publicRoutes)("%s", async (route) => {
    const context = await openContext();
    await audit(
      context,
      { locale: "pt-BR", theme: "light", width: 360 },
      route,
    );
  });
});

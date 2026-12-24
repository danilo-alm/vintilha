import { describe, expect, it } from "vitest";
import { e2e, openContext, ui, setupBrowser } from "./support/harness";

setupBrowser();

describe("what a visitor without a session reaches", () => {
  it("serves the landing itself, without redirecting", async () => {
    const { origin } = e2e();
    const home = await fetch(`${origin}/`, { redirect: "manual" });
    expect(home.status).toBe(200);
    expect(home.headers.get("location")).toBeNull();
    expect(await home.text()).toContain("hero-title");
  });
  it.each([
    "/demo",
    "/demo/accounts",
    "/sandbox",
    "/sandbox/accounts",
    "/sandbox/transactions",
    "/api/sandbox/accounts",
    "/api/sandbox/transactions",
    "/api/sandbox/organization",
  ])("no longer has the removed route %s", async (path) => {
    expect((await fetch(`${e2e().origin}${path}`)).status).toBe(404);
  });
  it("no longer has the demo session endpoint", async () => {
    const response = await fetch(`${e2e().origin}/api/sandbox/session`, {
      method: "POST",
    });
    expect(response.status).toBe(404);
  });
  it("refuses the private API", async () => {
    expect((await fetch(`${e2e().origin}/api/accounts`)).status).toBe(401);
  });
  it("offers an account and signing in on the landing, and sends private pages to login", async () => {
    const { origin } = e2e();
    const context = await openContext({
      viewport: { width: 360, height: 900 },
    });
    await context.addCookies([
      { name: "vintilha-locale", value: "pt-BR", url: origin },
    ]);
    const page = await context.newPage();
    await page.goto(origin);
    const links = page.getByRole("link", { name: "Entrar", exact: true });
    await ui(links).toHaveCount(1);
    await ui(
      page.getByRole("link", { name: "Já tenho conta", exact: true }),
    ).toHaveAttribute("href", "/login");
    await ui(
      page.getByRole("link", { name: "Criar conta", exact: true }).first(),
    ).toHaveAttribute("href", "/register");
    await links.click();
    await ui(page).toHaveURL(/\/login$/);
    await page.goto(`${origin}/app/accounts`);
    await ui(page).toHaveURL(/\/login$/);
  });
});

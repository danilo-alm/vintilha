import { describe, expect, it } from "vitest";
import messages from "@/messages/en.json";
import {
  api,
  applyDisplay,
  displayName,
  e2e,
  newPerson,
  openContext,
  signedIn,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";
import { seedAccount } from "./support/seed";

setupBrowser();

describe("signing in", () => {
  it("keeps an authenticated participant out of the login form after a reload", async () => {
    const { page } = await signedIn();
    await page.goto(`${e2e().origin}/login`);
    await ui(page).toHaveURL(/\/app$/u);
    await ui(page.getByRole("heading", { level: 1 })).toHaveText("Início");
    await ui(
      page.getByRole("button", { name: "Entrar", exact: true }),
    ).toHaveCount(0);
  });
  it("enters through the form and lands on the overview", async () => {
    const person = await newPerson();
    const context = await openContext({
      viewport: { width: 360, height: 900 },
    });
    await applyDisplay(context, await context.newPage(), {
      locale: "pt-BR",
      theme: "light",
      width: 360,
    });
    const page = context.pages()[0]!;
    await page.goto(`${e2e().origin}/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(person.email);
    await page.getByLabel("Senha", { exact: true }).fill(person.password);
    const crossing = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/access",
    );
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    // The handoff must finish before rendering: a streamed React redirect can
    // mount the development client and reload the previous login page.
    const handoff = await crossing;
    expect(handoff.status()).toBe(303);
    expect(handoff.headers()["content-type"]).toBeUndefined();
    await ui(page).toHaveURL(/\/app$/);
    await ui(page.getByRole("heading", { level: 1 })).toHaveText("Início");
  });
  it("gives one generic answer to a wrong password", async () => {
    const person = await newPerson();
    const context = await openContext();
    const page = await context.newPage();
    await page.goto(`${e2e().origin}/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(person.email);
    await page.getByLabel("Senha", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    const alert = page.getByRole("main").getByRole("alert");
    await ui(alert).toBeVisible();
    await ui(alert).toBeFocused();
    await ui(page).toHaveURL(/\/login$/);
  });
});

describe("the public home with a live session", () => {
  const displays: Display[] = [
    { locale: "pt-BR", theme: "light", width: 360 },
    { locale: "en", theme: "dark", width: 360 },
    { locale: "en", theme: "light", width: 1440 },
  ];
  it.each(displays.map((display) => [displayName(display), display] as const))(
    "reveals nothing private and leads to the workspace (%s)",
    async (_, display) => {
      const { origin } = e2e();
      const { person, context, page } = await signedIn();
      const nickname = "Private synthetic landing account";
      const account = await seedAccount(context, {
        nickname,
        institutionId: null,
      });
      await api(context).put(`/api/accounts/${account.id}/balance`, {
        version: null,
        date: "2026-11-01",
        amount: "12345.67",
        note: "Entirely fictitious privacy test",
      });
      await applyDisplay(context, page, display);
      const response = await page.goto(origin);
      expect(response?.status()).toBe(200);
      const html = await response!.text();
      for (const privateValue of [
        person.email,
        person.name,
        nickname,
        "12345.67",
        "12.345,67",
        "12,345.67",
        account.id,
      ])
        expect(html).not.toContain(privateValue);
      await ui(page.locator("body")).not.toContainText(person.email);
      await ui(page.locator("body")).not.toContainText(person.name);
      const links = page.getByRole("link", {
        name:
          display.locale === "en" ? "Open my workspace" : "Abrir meu espaço",
        exact: true,
      });
      await ui(links).toHaveCount(3);
      for (const link of await links.all()) {
        await ui(link).toHaveAttribute("href", "/app");
        const bounds = await link.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(display.width);
      }
      await links.first().click();
      await ui(page).toHaveURL(/\/app$/);
      await page.goto(`${origin}/app/accounts`);
      await ui(
        page.getByRole("link", { name: nickname, exact: true }),
      ).toBeVisible();
    },
  );
});

describe("signing out", () => {
  const english = { locale: "en", theme: "light", width: 1440 } as const;
  it("from the account menu closes the workspace and restores the public home", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await applyDisplay(context, page, english);
    const accountUrl = `${origin}/app/accounts/${account.id}`;
    await page.goto(accountUrl);
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await ui(page).toHaveURL(/\/login$/);
    await page.goto(accountUrl);
    await ui(page).toHaveURL(/\/login$/);
    await page.goto(origin);
    await ui(
      page
        .getByRole("banner")
        .getByRole("link", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await ui(
      page.getByRole("link", { name: "Open my workspace", exact: true }),
    ).toHaveCount(0);
  });
  it("clears another open tab when the signed-in identity changes", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const nickname = "Conta cache de sessão sintética";
    await seedAccount(context, { nickname });
    await applyDisplay(context, page, english);
    const otherPage = await context.newPage();

    await Promise.all([
      page.goto(`${origin}/app/accounts`),
      otherPage.goto(`${origin}/app/accounts`),
    ]);
    await ui(
      page.getByRole("link", { name: nickname, exact: false }),
    ).toBeVisible();
    await ui(
      otherPage.getByRole("link", { name: nickname, exact: false }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await ui(page).toHaveURL(/\/login$/);
    await ui(otherPage).toHaveURL(/\/login$/);
    await ui(
      otherPage.getByRole("link", { name: nickname, exact: false }),
    ).toHaveCount(0);
  });
  it("revokes the session: replaying the old cookie restores nothing", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    await applyDisplay(context, page, english);
    const issued = await context.cookies();
    const signedOut = await context.request.post(
      `${origin}/api/auth/sign-out`,
      {
        headers: { Origin: origin },
        data: {},
      },
    );
    expect(signedOut.ok()).toBe(true);
    await context.addCookies(issued);
    await page.goto(origin);
    await ui(
      page
        .getByRole("banner")
        .getByRole("link", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await ui(
      page.getByRole("link", { name: "Open my workspace", exact: true }),
    ).toHaveCount(0);
    expect((await context.request.get(`${origin}/api/accounts`)).status()).toBe(
      401,
    );
  });
});

describe("tenant isolation in the browser", () => {
  it("does not open another person's account, by address or by API", async () => {
    const { origin } = e2e();
    const owner = await signedIn();
    const account = await seedAccount(owner.context, { nickname: "Só minha" });
    const other = await signedIn();
    await applyDisplay(other.context, other.page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    // Assert the authorization boundary before waiting for the streamed page.
    expect(
      (
        await other.context.request.get(`${origin}/api/accounts/${account.id}`)
      ).status(),
    ).toBe(404);
    // The skeleton has already started the response, so the status stays 200: the content decides.
    await other.page.goto(`${origin}/app/accounts/${account.id}`, {
      waitUntil: "domcontentloaded",
    });
    await ui(
      other.page.getByRole("heading", {
        level: 1,
        name: messages.IdentityFlow.notFound,
      }),
    ).toBeAttached();
    await ui(other.page.locator("body")).not.toContainText("Só minha");
  });
});

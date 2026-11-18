import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "better-auth/crypto";
import type { BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fakeBrapiToken } from "./support/fake-brapi";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { BetterAuthAccess } from "@/adapters/identity/access";
import { createIdentityAuth } from "@/adapters/identity/better-auth";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";
import {
  applyDisplay,
  displayName,
  e2e,
  expectNoOverflow,
  newPerson,
  openContext,
  signIn as signInContext,
  ui,
  setupBrowser,
  type Display,
  type Person,
} from "./support/harness";
import { accountInput } from "./support/seed";

setupBrowser();

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
const request = (
  path: string,
  method = "GET",
  body?: unknown,
  cookie?: string,
  source = e2e().origin,
) =>
  fetch(`${e2e().origin}${path}`, {
    method,
    redirect: "manual",
    headers: {
      origin: source,
      ...(cookie ? { cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const signIn = (email: string, password: string) =>
  request("/api/auth/sign-in/email", "POST", { email, password });
const financialApis = [
  "/api/accounts",
  "/api/ledger/entries",
  "/api/cards",
  "/api/planning/goals",
  "/api/investments/portfolio",
];
const everyDisplay: Display[] = (["pt-BR", "en"] as const).flatMap((locale) =>
  (["light", "dark"] as const).flatMap((theme) =>
    [360, 768, 1440].map((width) => ({ locale, theme, width })),
  ),
);
const temporary = "Initial synthetic password 2026!";
const chosen = "Chosen synthetic password 2026!";
const reset = "Reset synthetic password 2026!";

let superuser: Pool, runtime: Pool;
let owner: Person;
let adminCookie: string;
beforeAll(async () => {
  superuser = new Pool({
    connectionString: process.env.VINTILHA_TEST_DATABASE_URL,
    max: 1,
  });
  runtime = new Pool({ connectionString: e2e().runtimeUrl, max: 1 });
  // The only administrator this installation can ever have: every test below shares this one.
  owner = await newPerson({ role: "administrator" });
  const login = await signIn(owner.email, owner.password);
  expect(login.status).toBe(200);
  expect((await login.clone().json()).twoFactorRedirect).toBeUndefined();
  adminCookie = cookiesOf(login);
});
afterAll(async () => {
  await superuser?.end();
  await runtime?.end();
});

/** Created by the administrator, as the beta does; the initial password must be changed. */
async function newParticipant(password = temporary) {
  const id = randomUUID();
  const user = {
    email: `participant-${id}@beta.synthetic.invalid`,
    name: "Participante do beta",
    password,
  };
  const created = await request("/api/admin/users", "POST", user, adminCookie);
  expect(created.status).toBe(201);
  const listed = await (
    await request("/api/admin/users", "GET", undefined, adminCookie)
  ).json();
  const record = listed.find((v: { email: string }) => v.email === user.email);
  return { ...user, id: record.userId as string, record };
}
async function activeParticipant() {
  const user = await newParticipant();
  const pending = cookiesOf(await signIn(user.email, temporary));
  expect(
    (
      await request(
        "/api/access/change-password",
        "POST",
        { currentPassword: temporary, newPassword: chosen },
        pending,
      )
    ).status,
  ).toBe(200);
  return { ...user, cookie: cookiesOf(await signIn(user.email, chosen)) };
}

describe("provisioning the administrator", () => {
  it("has no financial tenant", async () => {
    const { rowCount } = await superuser.query(
      "SELECT id FROM vintilha.tenants WHERE owner_user_id=$1",
      [owner.userId],
    );
    expect(rowCount).toBe(0);
  });
  it("cannot be repeated", async () => {
    const email = `second-${randomUUID()}@admin.synthetic.invalid`;
    const env = e2e();
    const keys = await LocalKeyProvider.fromFile(env.keyPath);
    const migrator = new Pool({ connectionString: env.migratorUrl, max: 1 });
    try {
      const store = new EncryptedIdentityStore(
        migrator,
        new RecordEnvelope(keys),
        Buffer.from(env.indexKeyHex, "hex"),
        env.installationId,
      );
      await expect(
        store.provision(email, "Segundo", await hashPassword(temporary), {
          role: "administrator",
          mustChangePassword: false,
        }),
      ).rejects.toThrow();
    } finally {
      keys.destroy();
      await migrator.end();
    }
    const { rowCount } = await superuser.query(
      "SELECT id FROM vintilha_identity.records WHERE lookup=$1",
      [email],
    );
    expect(rowCount).toBe(0);
  });
  it("cannot be granted, nor its audit erased, by the application's role", async () => {
    await expect(
      runtime.query(
        "UPDATE vintilha_identity.access_accounts SET role='administrator' WHERE user_id=$1",
        [owner.userId],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.query("DELETE FROM vintilha_identity.audit_events"),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("closed beta for anonymous visitors", () => {
  it("refuses the administration API and sends the area to login", async () => {
    expect((await request("/api/admin/users")).status).toBe(401);
    expect((await request("/admin")).headers.get("location")).toBe("/login");
  });
  it("does not open public sign-up", async () => {
    const response = await request("/api/auth/sign-up/email", "POST", {
      email: "public@synthetic.invalid",
      password: temporary,
      name: "Public",
    });
    expect(response.ok).toBe(false);
  });
});

describe("the administrator and financial data", () => {
  it("is taken to the administration area, even from a financial address", async () => {
    const destination = await request(
      "/api/access/destination",
      "GET",
      undefined,
      adminCookie,
    );
    expect((await destination.json()).destination).toBe("/admin");
    const page = await request("/app/accounts", "GET", undefined, adminCookie);
    expect(page.headers.get("location")).toBe("/admin");
  });
  it.each(financialApis)("cannot read %s", async (path) => {
    expect((await request(path, "GET", undefined, adminCookie)).status).toBe(
      403,
    );
  });
  it("cannot read a participant's account", async () => {
    const user = await activeParticipant();
    const created = await request(
      "/api/accounts",
      "POST",
      accountInput({ nickname: "Conta financeira sintética beta" }),
      user.cookie,
    );
    expect(created.status).toBe(201);
    const { account } = await created.json();
    expect(
      (
        await request(
          `/api/accounts/${account.id}`,
          "GET",
          undefined,
          adminCookie,
        )
      ).status,
    ).toBe(403);
  });
});

describe("creating a participant", () => {
  const user = () => ({
    email: `participant-${randomUUID()}@beta.synthetic.invalid`,
    name: "Participante do beta",
    password: temporary,
  });
  it("refuses another origin", async () => {
    const response = await request(
      "/api/admin/users",
      "POST",
      user(),
      adminCookie,
      "https://untrusted.synthetic.invalid",
    );
    expect(response.status).toBe(403);
  });
  it("cannot create a second administrator through a field", async () => {
    const response = await request(
      "/api/admin/users",
      "POST",
      { ...user(), role: "administrator" },
      adminCookie,
    );
    expect(response.status).toBe(400);
  });
  it("refuses a repeated e-mail", async () => {
    const body = user();
    expect(
      (await request("/api/admin/users", "POST", body, adminCookie)).status,
    ).toBe(201);
    expect(
      (await request("/api/admin/users", "POST", body, adminCookie)).status,
    ).toBe(409);
  });
  it("lists it as a participant who must change the password, and hides the owner", async () => {
    const { record } = await newParticipant();
    expect(record).toMatchObject({
      role: "participant",
      blocked: false,
      mustChangePassword: true,
    });
    const listed = await (
      await request("/api/admin/users", "GET", undefined, adminCookie)
    ).json();
    expect(
      listed.some((v: { userId: string }) => v.userId === owner.userId),
    ).toBe(false);
  });
  it("can also be done from the screen", async () => {
    const context = await openContext();
    await signInContext(context, owner);
    const page = await context.newPage();
    await applyDisplay(context, page, {
      locale: "en",
      theme: "light",
      width: 1440,
    });
    await page.goto(`${e2e().origin}/admin/users`);
    const email = `ui-beta-${randomUUID()}@synthetic.invalid`;
    await page.getByRole("button", { name: "New account" }).click();
    const creation = page.getByRole("dialog");
    await creation
      .getByLabel("Name", { exact: true })
      .fill("UI Beta Synthetic");
    await creation.getByLabel("Email", { exact: true }).fill(email);
    await creation
      .getByLabel("Initial password", { exact: true })
      .fill(temporary);
    await creation
      .getByRole("button", { name: "Create access account", exact: true })
      .click();
    await ui(page.getByText(email, { exact: true })).toBeVisible();
  });
});

describe("a pending password change", () => {
  let cookie: string;
  beforeAll(async () => {
    const user = await newParticipant();
    const login = await signIn(user.email, temporary);
    expect(login.status).toBe(200);
    cookie = cookiesOf(login);
  });
  it.each([
    "/app",
    "/app/accounts",
    "/app/transactions/new",
    "/app/planning",
    "/app/investments",
  ])("redirects %s to the change", async (path) => {
    const response = await request(path, "GET", undefined, cookie);
    expect(response.headers.get("location")).toBe("/change-password");
  });
  it.each([...financialApis, "/api/ledger/export"])(
    "closes %s",
    async (path) => {
      const denied = await request(path, "GET", undefined, cookie);
      expect(denied.status).toBe(403);
      expect(await denied.json()).toMatchObject({
        error: "passwordChangeRequired",
      });
    },
  );
  it("closes the administration API", async () => {
    expect(
      (await request("/api/admin/users", "GET", undefined, cookie)).status,
    ).toBe(403);
  });
  it.each([
    [
      "/api/auth/change-password",
      { currentPassword: temporary, newPassword: chosen },
    ],
    [
      "/api/auth/update-user",
      { mustChangePassword: false, role: "administrator" },
    ],
  ])("has no way around through %s", async (path, body) => {
    expect((await request(path, "POST", body, cookie)).status).toBe(404);
  });
  it.each([
    [
      "a wrong current password",
      { currentPassword: "wrong", newPassword: chosen },
    ],
    [
      "reusing the temporary one",
      { currentPassword: temporary, newPassword: temporary },
    ],
    ["a short one", { currentPassword: temporary, newPassword: "short" }],
  ])("refuses %s", async (_, body) => {
    const response = await request(
      "/api/access/change-password",
      "POST",
      body,
      cookie,
    );
    expect(response.status).toBe(400);
  });
});

describe("change password screen", () => {
  let context: BrowserContext;
  beforeAll(async () => {
    const user = await newParticipant();
    context = await openContext();
    await signInContext(context, {
      email: user.email,
      password: temporary,
      name: user.name,
      userId: user.id,
    });
  });
  it.each(
    everyDisplay.map((display) => [displayName(display), display] as const),
  )("is localized, contained and accessible (%s)", async (_, display) => {
    const page = await context.newPage();
    await applyDisplay(context, page, display);
    await page.goto(`${e2e().origin}/change-password`);
    await ui(page.getByRole("heading", { level: 1 })).toHaveText(
      display.locale === "en" ? "Change your password" : "Troque sua senha",
    );
    await expectNoOverflow(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (
      display.locale === "pt-BR" &&
      display.theme === "light" &&
      display.width === 360
    ) {
      await mkdir(resolve("test-results/e2e"), { recursive: true });
      await page.screenshot({
        path: resolve("test-results/e2e/password-mobile.png"),
        fullPage: true,
      });
    }
  });
});

describe("changing the password", () => {
  it("goes from the first login to financial access, invalidating the old session", async () => {
    const { origin } = e2e();
    const user = await newParticipant();
    const pending = cookiesOf(await signIn(user.email, temporary));
    const context = await openContext({
      viewport: { width: 360, height: 900 },
    });
    const page = await context.newPage();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 360,
    });
    await page.goto(`${origin}/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(user.email);
    await page.getByLabel("Senha", { exact: true }).fill(temporary);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await ui(page).toHaveURL(/\/change-password$/u);
    const current = page.getByLabel("Senha inicial ou temporária", {
      exact: true,
    });
    await current.fill(temporary);
    await current.focus();
    // The show-password toggle is a tab stop of its own, between the two fields.
    await page.keyboard.press("Tab");
    await ui(
      page.getByRole("button", { name: "Mostrar senha" }).first(),
    ).toBeFocused();
    // So is the contextual help beside the next field's label (D-42).
    await page.keyboard.press("Tab");
    await ui(
      page.getByRole("button", { name: "Ajuda sobre Nova senha" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    const next = page.getByLabel("Nova senha", { exact: true });
    await ui(next).toBeFocused();
    await next.fill(chosen);
    const confirmation = page.getByLabel("Confirme a nova senha", {
      exact: true,
    });
    await confirmation.fill("Mismatched synthetic password");
    const save = page.getByRole("button", {
      name: "Salvar nova senha",
      exact: true,
    });
    await save.click();
    await ui(page.getByRole("main").getByRole("alert")).toHaveText(
      "A confirmação precisa ser igual à nova senha.",
    );
    await confirmation.fill(chosen);
    await save.click();
    await ui(page).toHaveURL(/\/login\?passwordChanged=1$/u);
    await ui(
      page.getByRole("status").filter({ hasText: "Senha alterada" }),
    ).toBeVisible();
    expect(
      (await request("/api/accounts", "GET", undefined, pending)).status,
    ).toBe(401);
    expect((await signIn(user.email, temporary)).ok).toBe(false);
    const active = cookiesOf(await signIn(user.email, chosen));
    expect(
      (await request("/api/accounts", "GET", undefined, active)).status,
    ).toBe(200);
    expect(
      (await request("/api/admin/overview", "GET", undefined, active)).status,
    ).toBe(403);
    expect(
      (await request("/admin/users", "GET", undefined, active)).headers.get(
        "location",
      ),
    ).toBe("/app");
  });
});

describe("participant lifecycle", () => {
  it("blocks at once, including an authorization already issued", async () => {
    const env = e2e();
    const user = await activeParticipant();
    const endpoint = `/api/admin/users/${user.id}`;
    const keys = await LocalKeyProvider.fromFile(env.keyPath);
    const store = new EncryptedIdentityStore(
      runtime,
      new RecordEnvelope(keys),
      Buffer.from(env.indexKeyHex, "hex"),
      env.installationId,
    );
    try {
      const access = new BetterAuthAccess(
        createIdentityAuth(store, {
          origin: env.origin,
          secret: env.authSecret,
        }),
        store,
      );
      const grant = await access.authorize(user.cookie, "accounts:read");
      expect(
        (await request(endpoint, "PATCH", { action: "block" }, adminCookie))
          .status,
      ).toBe(200);
      expect((await signIn(user.email, chosen)).ok).toBe(false);
      expect(
        (await request("/api/accounts", "GET", undefined, user.cookie)).status,
      ).toBe(401);
      await expect(access.verify(grant, "accounts:read")).rejects.toMatchObject(
        {
          code: "unauthenticated",
        },
      );
    } finally {
      keys.destroy();
    }
  });
  it("reactivating requires a new session", async () => {
    const user = await activeParticipant();
    const endpoint = `/api/admin/users/${user.id}`;
    await request(endpoint, "PATCH", { action: "block" }, adminCookie);
    expect(
      (await request(endpoint, "PATCH", { action: "reactivate" }, adminCookie))
        .status,
    ).toBe(200);
    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(401);
    const fresh = cookiesOf(await signIn(user.email, chosen));
    expect(
      (await request("/api/accounts", "GET", undefined, fresh)).status,
    ).toBe(200);
  });
  it("a reset requires a new change, and keeps the person's data", async () => {
    const user = await activeParticipant();
    const created = await request(
      "/api/accounts",
      "POST",
      accountInput({ nickname: "Conta financeira sintética beta" }),
      user.cookie,
    );
    const { account } = await created.json();
    const endpoint = `/api/admin/users/${user.id}`;
    expect(
      (
        await request(
          endpoint,
          "PATCH",
          { action: "resetPassword", password: reset },
          adminCookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(401);
    expect((await signIn(user.email, chosen)).ok).toBe(false);
    const resetCookie = cookiesOf(await signIn(user.email, reset));
    expect(
      (await request("/api/accounts", "GET", undefined, resetCookie)).status,
    ).toBe(403);
    expect(
      (
        await request(
          "/api/access/change-password",
          "POST",
          { currentPassword: reset, newPassword: chosen },
          resetCookie,
        )
      ).status,
    ).toBe(200);
    const final = cookiesOf(await signIn(user.email, chosen));
    const own = await request(
      `/api/accounts/${account.id}`,
      "GET",
      undefined,
      final,
    );
    expect(own.status).toBe(200);
    expect((await own.json()).account.nickname).toBe(
      "Conta financeira sintética beta",
    );
  });
  it("cannot act on the administrator, and a deletion needs its confirmations", async () => {
    const user = await newParticipant();
    expect(
      (
        await request(
          `/api/admin/users/${owner.userId}`,
          "PATCH",
          { action: "block" },
          adminCookie,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await request(
          `/api/admin/users/${owner.userId}`,
          "DELETE",
          { password: owner.password, confirmation: owner.email },
          adminCookie,
        )
      ).status,
    ).toBe(404);
    expect(
      (await request(`/api/admin/users/${user.id}`, "DELETE", {}, adminCookie))
        .status,
    ).toBe(400);
  });
  it("leaves an audit trail with no secret or financial data in it", async () => {
    const user = await activeParticipant();
    const endpoint = `/api/admin/users/${user.id}`;
    const nickname = "Conta financeira sintética auditada";
    await request(
      "/api/accounts",
      "POST",
      accountInput({ nickname }),
      user.cookie,
    );
    await request(endpoint, "PATCH", { action: "block" }, adminCookie);
    await request(endpoint, "PATCH", { action: "reactivate" }, adminCookie);
    await request(
      endpoint,
      "PATCH",
      { action: "resetPassword", password: reset },
      adminCookie,
    );
    const { rows } = await superuser.query(
      "SELECT row_to_json(e)::text AS event FROM vintilha_identity.audit_events e",
    );
    const audit = rows.map((row) => row.event).join("\n");
    for (const value of [
      owner.password,
      temporary,
      chosen,
      reset,
      adminCookie,
      user.email,
      nickname,
    ])
      expect(audit).not.toContain(value);
    for (const action of [
      "administrator.provisioned",
      "participant.created",
      "participant.blocked",
      "participant.reactivated",
      "participant.password_reset",
      "password.changed",
      "session.started",
    ]) {
      const { events } = await (
        await request(
          `/api/admin/audit?action=${action}&limit=1`,
          "GET",
          undefined,
          adminCookie,
        )
      ).json();
      expect(events.map((e: { action: string }) => e.action)).toEqual([action]);
    }
  });
});

describe("administration screens", () => {
  let context: BrowserContext;
  let detail: string;
  beforeAll(async () => {
    context = await openContext();
    await signInContext(context, owner);
    detail = `/admin/users/${(await activeParticipant()).id}`;
  });
  it("restores the administrator's destination when login is reloaded with a live session", async () => {
    const page = await context.newPage();
    await page.goto(`${e2e().origin}/login`);
    await ui(page).toHaveURL(/\/admin$/u);
    await ui(page.getByRole("heading", { level: 1 })).toBeVisible();
    await ui(
      page.getByRole("button", { name: "Entrar", exact: true }),
    ).toHaveCount(0);
  });
  for (const route of [
    "/admin",
    "/admin/users",
    "account detail",
    "/admin/security",
    "/admin/integrations",
    "/admin/email",
    "/admin/operations",
    "/admin/audit",
  ])
    it.each(
      everyDisplay.map((display) => [displayName(display), display] as const),
    )(
      `${route} offers no financial navigation and is accessible (%s)`,
      async (_, display) => {
        const page = await context.newPage();
        await applyDisplay(context, page, display);
        await page.goto(
          `${e2e().origin}${route === "account detail" ? detail : route}`,
        );
        await ui(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await page.locator('a[href^="/app"]').count()).toBe(0);
        await expectNoOverflow(page);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        );
        // Evidence for a person to look at: lint and tests do not reveal poorly used space.
        if (display.locale === "pt-BR") {
          await mkdir(resolve("test-results/e2e/admin"), { recursive: true });
          const slug = route.replace(/\W+/gu, "-").replace(/^-|-$/gu, "");
          await page.screenshot({
            path: resolve(
              `test-results/e2e/admin/${slug}-${display.width}-${display.theme}.png`,
            ),
            fullPage: true,
          });
        }
      },
    );
  it("lands the administrator on the area after the form", async () => {
    const fresh = await openContext({ viewport: { width: 360, height: 900 } });
    const page = await fresh.newPage();
    await applyDisplay(fresh, page, {
      locale: "pt-BR",
      theme: "light",
      width: 360,
    });
    await page.goto(`${e2e().origin}/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(owner.email);
    await page.getByLabel("Senha", { exact: true }).fill(owner.password);
    const crossing = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/access",
    );
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    const handoff = await crossing;
    expect(handoff.status()).toBe(303);
    expect(handoff.headers()["content-type"]).toBeUndefined();
    await ui(page).toHaveURL(/\/admin$/u);
    await ui(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

describe("administration console", () => {
  let context: BrowserContext;
  beforeAll(async () => {
    context = await openContext();
    await signInContext(context, owner);
  });
  async function open(path: string, width = 1440) {
    const page = await context.newPage();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width,
    });
    await page.goto(`${e2e().origin}${path}`);
    await ui(page.getByRole("heading", { level: 1 })).toBeVisible();
    return page;
  }
  const patch = (id: string, body: unknown) =>
    request(`/api/admin/users/${id}`, "PATCH", body, adminCookie);

  it("reaches every module from the drawer on a phone", async () => {
    const page = await open("/admin", 360);
    await page.getByRole("button", { name: "Abrir navegação" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("link", { name: "Auditoria" }).click();
    await ui(page).toHaveURL(/\/admin\/audit$/u);
    await ui(page.getByRole("heading", { level: 1 })).toHaveText("Auditoria");
  });
  it("keeps the account menu out of the financial area", async () => {
    const page = await open("/admin");
    await page.getByRole("button", { name: "Menu da conta" }).click();
    await ui(page.getByRole("menuitem", { name: "Sair" })).toBeVisible();
    expect(
      await page.locator('a[href^="/app"], a[href="/modules"]').count(),
    ).toBe(0);
    await ui(page.getByRole("button", { name: "Ocultar valores" })).toHaveCount(
      0,
    );
  });
  it("points the overview at what needs attention", async () => {
    const user = await newParticipant();
    await patch(user.id, { action: "block" });
    const page = await open("/admin");
    const panel = page.getByRole("region", { name: "Precisa de atenção" });
    await panel.getByRole("link", { name: /bloqueada/u }).click();
    await ui(page).toHaveURL(/status=blocked$/u);
    await ui(page.getByRole("link", { name: user.name }).first()).toBeVisible();
    await patch(user.id, { action: "reactivate" });
  });
  it("finds an account by typing, and keeps the query in the address", async () => {
    const user = await newParticipant();
    const page = await open("/admin/users");
    const search = page.getByRole("searchbox", {
      name: "Buscar por nome ou e-mail",
    });
    await search.fill(user.email);
    await ui(page).toHaveURL(/q=participant/u);
    await ui(page.getByText(user.email, { exact: true })).toBeVisible();
    await ui(
      page.getByRole("status").filter({ hasText: "1 conta" }),
    ).toBeAttached();
    await search.fill(`no-such-${randomUUID()}`);
    await ui(
      page.getByText("Nenhuma conta corresponde a esses filtros"),
    ).toBeVisible();
  });
  it("edits an account and records that in its history", async () => {
    const user = await activeParticipant();
    const page = await open(`/admin/users/${user.id}`);
    await page.getByRole("button", { name: "Editar conta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Nome", { exact: true })
      .fill("Nome editado sintético");
    await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    await ui(page.getByRole("heading", { level: 1 })).toHaveText(
      "Nome editado sintético",
    );
    await ui(page.getByText(/alterou os dados de/u).first()).toBeVisible();
  });
  it("refuses an e-mail already in use, keeping the dialog open", async () => {
    const [first, second] = [await newParticipant(), await newParticipant()];
    const page = await open(`/admin/users/${first.id}`);
    await page.getByRole("button", { name: "Editar conta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("E-mail", { exact: true }).fill(second.email);
    await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    await ui(dialog.getByRole("alert")).toHaveText(
      "Já existe uma conta com esse e-mail.",
    );
  });
  it("sets a temporary password from the detail", async () => {
    const user = await activeParticipant();
    const page = await open(`/admin/users/${user.id}`);
    await page.getByRole("button", { name: "Senha temporária" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Senha temporária", { exact: true }).fill(reset);
    await dialog
      .getByRole("button", { name: "Definir senha temporária" })
      .click();
    await ui(page.getByText("Troca pendente").first()).toBeVisible();
    expect((await signIn(user.email, reset)).status).toBe(200);
  });
  it("ends every session, which the person really loses", async () => {
    const user = await activeParticipant();
    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(200);
    const page = await open(`/admin/users/${user.id}`);
    await page.getByRole("button", { name: "Encerrar sessões" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Encerrar sessões" })
      .click();
    await ui(page.getByText("Nenhuma sessão ativa")).toBeVisible();
    await ui(
      page.getByRole("button", { name: "Encerrar sessões" }),
    ).toBeDisabled();
    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(401);
  });
  it("blocks and reactivates after stating the consequence", async () => {
    const user = await activeParticipant();
    const page = await open(`/admin/users/${user.id}`);
    await page.getByRole("button", { name: "Bloquear" }).click();
    const dialog = page.getByRole("dialog");
    await ui(dialog).toBeFocused();
    await ui(dialog.getByText(/perde o acesso agora/u)).toBeVisible();
    await dialog.getByRole("button", { name: "Bloquear" }).click();
    await ui(
      page.getByRole("main").locator("header").getByText("Bloqueada"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Reativar" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reativar" })
      .click();
    await ui(
      page.getByRole("main").locator("header").getByText("Bloqueada"),
    ).toHaveCount(0);
  });
  it("keeps a very long e-mail readable inside the deletion dialog", async () => {
    const email = `${"nome.muito.longo.".repeat(9)}${randomUUID()}@synthetic.invalid`;
    expect(
      (
        await request(
          "/api/admin/users",
          "POST",
          { email, name: "Nome longo sintético", password: temporary },
          adminCookie,
        )
      ).status,
    ).toBe(201);
    const listed = await (
      await request("/api/admin/users", "GET", undefined, adminCookie)
    ).json();
    const { userId } = listed.find((v: { email: string }) => v.email === email);
    const page = await open(`/admin/users/${userId}`, 360);
    await page.getByRole("button", { name: "Excluir conta" }).click();
    const dialog = page.getByRole("dialog");
    await ui(dialog).toBeVisible();
    const label = dialog.locator("label").filter({ hasText: email });
    const [dialogBox, labelBox] = await Promise.all([
      dialog.boundingBox(),
      label.boundingBox(),
    ]);
    expect(labelBox!.x + labelBox!.width).toBeLessThanOrEqual(
      dialogBox!.x + dialogBox!.width,
    );
    expect(
      await label.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
  });
  it("deletes only with the right e-mail and password, leaving just the trail", async () => {
    const user = await activeParticipant();
    const created = await request(
      "/api/accounts",
      "POST",
      accountInput({ nickname: "Conta sintética a excluir" }),
      user.cookie,
    );
    expect(created.status).toBe(201);
    const page = await open(`/admin/users/${user.id}`);
    await page.getByRole("button", { name: "Excluir conta" }).click();
    const dialog = page.getByRole("dialog");
    const email = dialog.getByRole("textbox", { name: /Digite o e-mail/u });
    const password = dialog.getByLabel("Sua senha de administrador", {
      exact: true,
    });
    const confirm = dialog.getByRole("button", {
      name: "Excluir definitivamente",
    });

    await email.fill("outra-conta@synthetic.invalid");
    await password.fill(owner.password);
    await confirm.click();
    await ui(dialog.getByRole("alert")).toHaveText(
      "O e-mail digitado não é o desta conta.",
    );

    await email.fill(user.email);
    await password.fill("Wrong synthetic password 2026!");
    await confirm.click();
    await ui(dialog.getByRole("alert")).toHaveText(
      "Senha de administrador incorreta.",
    );
    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(200);

    await password.fill(owner.password);
    await confirm.click();
    await ui(page).toHaveURL(/\/admin\/users\?notice=deleted/u);
    await ui(page.getByText(/^Conta excluída\./u)).toBeVisible();
    await ui(page.getByText(user.email, { exact: true })).toHaveCount(0);

    expect(
      (await request("/api/accounts", "GET", undefined, user.cookie)).status,
    ).toBe(401);
    expect((await signIn(user.email, chosen)).ok).toBe(false);
    const { rows } = await superuser.query(
      "SELECT 1 FROM vintilha.tenants WHERE owner_user_id=$1",
      [user.id],
    );
    expect(rows).toEqual([]);

    await page.goto(`${e2e().origin}/admin/users/${user.id}`);
    await ui(page.getByText("Conta não encontrada").first()).toBeVisible();

    await page.goto(`${e2e().origin}/admin/audit?account=${user.id}`);
    const row = page.getByRole("listitem").filter({ hasText: "excluiu" });
    await ui(row).toContainText("Conta excluída");
    await ui(row).toContainText(`#${user.id.slice(0, 8)}`);
    await ui(page.getByRole("combobox", { name: "Conta" })).toContainText(
      "Conta excluída",
    );
    await ui(page.getByText(user.name)).toHaveCount(0);
  });
  it("filters the trail by category and account, one page at a time", async () => {
    const user = await newParticipant();
    // 32 events in one category, for a second page of the default 30.
    for (let round = 0; round < 16; round++) {
      await patch(user.id, { action: "block" });
      await patch(user.id, { action: "reactivate" });
    }
    const page = await open(`/admin/audit?account=${user.id}`);
    await page
      .getByRole("main")
      .getByRole("link", { name: "Segurança" })
      .click();
    await ui(page).toHaveURL(/category=security/u);
    await ui(page).toHaveURL(new RegExp(`account=${user.id}`, "u"));
    const rows = page.getByRole("main").locator("ol > li");
    await ui(rows).toHaveCount(30);
    await page.getByRole("link", { name: "Mais antigos" }).click();
    await ui(page).toHaveURL(/cursor=/u);
    await ui(rows).toHaveCount(2);
    await ui(page).toHaveURL(new RegExp(`account=${user.id}`, "u"));
    await ui(page.getByRole("link", { name: "Mais antigos" })).toHaveCount(0);
    await page.getByRole("link", { name: "Mais recentes" }).click();
    await ui(rows).toHaveCount(30);

    await page.getByRole("main").getByRole("link", { name: "Acessos" }).click();
    await ui(
      page.getByText("Nenhum evento corresponde a esses filtros"),
    ).toBeVisible();
    await page.getByRole("link", { name: "Limpar filtros" }).first().click();
    await ui(page).toHaveURL(/\/admin\/audit$/u);
    await ui(rows.first()).toBeVisible();
  });
  it("exports what is filtered as a CSV without names", async () => {
    const user = await newParticipant();
    const response = await request(
      `/api/admin/audit/export?account=${user.id}`,
      "GET",
      undefined,
      adminCookie,
    );
    expect(response.headers.get("content-type")).toContain("text/csv");
    const lines = (await response.text()).split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("participant.created");
    expect(lines.join()).not.toContain(user.name);
    expect(lines.join()).not.toContain(user.email);
    const page = await open(`/admin/audit?account=${user.id}`);
    await ui(page.getByRole("link", { name: "Exportar CSV" })).toHaveAttribute(
      "href",
      `/api/admin/audit/export?account=${user.id}`,
    );
  });
  it("survives an address with invalid filters", async () => {
    const page = await open("/admin/audit?from=not-a-date&utm=ignored");
    await ui(page.getByText(/não eram válidos/u)).toBeVisible();
    await ui(
      page.getByRole("main").getByRole("listitem").first(),
    ).toBeVisible();
  });
  it("shows integrations as they really are, with no configuration value", async () => {
    const page = await open("/admin/integrations");
    const card = (name: string) =>
      page.locator("div").filter({
        has: page.getByRole("heading", { level: 3, name, exact: true }),
      });
    await ui(card("Banco de dados").last()).toContainText("Operacional");
    await ui(card("Chaves de cifragem").last()).toContainText("Operacional");
    // The worker harness now provides a real private RustFS bucket; connectors still have no adapter.
    await ui(card("Armazenamento de arquivos").last()).toContainText(
      "Operacional",
    );
    // The harness configures the Polp sandbox against a loopback double.
    await ui(card("Open Finance").last()).toContainText("Operacional");
    await ui(card("Inteligência artificial").last()).toContainText(
      "Não implementado",
    );
    // The harness configures brapi against a loopback double; its status spends no request.
    await ui(card("Preços de mercado").last()).toContainText("Operacional");
    await page.getByRole("button", { name: "Verificar agora" }).click();
    await ui(
      page.getByRole("button", { name: "Verificar agora" }),
    ).toBeEnabled();
    const html = await page.content();
    for (const secret of [
      e2e().runtimeUrl,
      e2e().keyPath,
      e2e().authSecret,
      new URL(e2e().runtimeUrl).password,
      process.env.OBJECT_STORAGE_ENDPOINT!,
      process.env.OBJECT_STORAGE_ACCESS_KEY_ID!,
      process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY!,
      fakeBrapiToken,
      e2e().brapiOrigin,
    ])
      expect(html).not.toContain(secret);
  });
  it("tells production blockers apart from what is in place", async () => {
    const page = await open("/admin/operations");
    await ui(page.getByText(/continua bloqueada/u)).toBeVisible();
    await ui(page.getByText("3 de 10 itens concluídos")).toBeVisible();
    await ui(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "30",
    );
  });
  it("summarizes access posture from real accounts", async () => {
    const user = await newParticipant();
    const page = await open("/admin/security");
    await ui(page.getByRole("progressbar")).toBeVisible();
    await ui(
      page
        .getByRole("region", { name: "Trocas pendentes" })
        .getByRole("link")
        .first(),
    ).toBeVisible();
    await page.goto(`${e2e().origin}/admin/users/${user.id}`);
    await ui(page.getByRole("heading", { level: 1 })).toHaveText(user.name);
  });
  it.each(["00000000-0000-4000-8000-000000000000", "not-a-uuid"])(
    "answers a friendly not-found for %s",
    async (id) => {
      const page = await context.newPage();
      await applyDisplay(context, page, {
        locale: "pt-BR",
        theme: "light",
        width: 1440,
      });
      await page.goto(`${e2e().origin}/admin/users/${id}`);
      await ui(page.getByRole("heading", { level: 1 })).toHaveText(
        "Conta não encontrada",
      );
      expect(await page.locator('a[href^="/app"]').count()).toBe(0);
    },
  );
});

describe("operational e-mail", () => {
  let context: BrowserContext;
  let participant: Awaited<ReturnType<typeof activeParticipant>>;
  let tenant: string;
  beforeAll(async () => {
    context = await openContext();
    await signInContext(context, owner);
    participant = await activeParticipant();
    const { rows } = await superuser.query<{ id: string }>(
      "SELECT id FROM vintilha.tenants WHERE owner_user_id=$1",
      [participant.id],
    );
    tenant = rows[0]!.id;
  });
  // The queue and the history are one per installation: nothing here may leak into another test.
  afterEach(async () => {
    await superuser.query("SELECT vintilha_jobs.email_set_paused(false)");
    await superuser.query(
      "DELETE FROM vintilha_jobs.email_messages WHERE tenant_id=$1",
      [tenant],
    );
  });
  async function seedMessage(
    state: string,
    extra: {
      attempts?: number;
      error?: string;
      retryable?: boolean;
      accepted?: boolean;
    } = {},
  ) {
    const id = randomUUID();
    await superuser.query(
      `INSERT INTO vintilha_jobs.email_messages
         (id,tenant_id,actor_id,kind,idempotency_hash,state,attempts,last_error,retryable,accepted_at)
       VALUES($1,$2,$3,'diagnostic',$4,$5,$6,$7,$8,$9)`,
      [
        id,
        tenant,
        participant.id,
        randomBytes(32).toString("hex"),
        state,
        extra.attempts ?? 1,
        extra.error ?? null,
        extra.retryable ?? false,
        extra.accepted ? new Date() : null,
      ],
    );
    return id;
  }
  const stateOf = async (id: string) =>
    (
      await superuser.query<{ state: string; retryable: boolean }>(
        "SELECT state,retryable FROM vintilha_jobs.email_messages WHERE id=$1",
        [id],
      )
    ).rows[0]!;
  const auditCount = async (action: string) =>
    (
      await superuser.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM vintilha_identity.audit_events WHERE action=$1",
        [action],
      )
    ).rows[0]!.count;
  async function open(width = 1440) {
    const page = await context.newPage();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width,
    });
    await page.goto(`${e2e().origin}/admin/email`);
    await ui(
      page.getByRole("heading", { level: 1, name: "E-mail" }),
    ).toBeVisible();
    return page;
  }

  it("reports honestly that no provider is configured", async () => {
    const page = await open();
    // The worker publishes on its dispatch, which may not have run yet.
    await expect
      .poll(
        async () => {
          await page.reload();
          return page.getByText("Não configurado", { exact: true }).count();
        },
        { timeout: 60_000, interval: 1000 },
      )
      .toBe(1);
    await ui(page.getByRole("heading", { name: "Brevo" })).toBeVisible();
    await ui(page.getByText("Não informado")).toBeVisible();
    // Unknown is neither approval nor failure.
    await ui(page.getByText("Desconhecido", { exact: true })).toHaveCount(2);
    await ui(page.getByText("Verificado", { exact: true })).toHaveCount(0);
    await ui(page.getByText("Não verificado", { exact: true })).toHaveCount(0);
    await ui(
      page.getByRole("note").getByText(/Nenhum fluxo do produto/u),
    ).toBeVisible();
    await ui(page.getByText("Nenhum ainda")).toBeVisible();
    await ui(
      page
        .getByRole("list", { name: /Configuração de E-mail/u })
        .getByText("EMAIL_PROVIDER"),
    ).toBeVisible();
  });
  it("is reachable from the navigation of the platform area", async () => {
    const page = await context.newPage();
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width: 1440,
    });
    await page.goto(`${e2e().origin}/admin/integrations`);
    await page.getByRole("link", { name: "E-mail", exact: true }).click();
    await ui(page).toHaveURL(/\/admin\/email$/u);
    await ui(
      page.getByRole("heading", { level: 1, name: "E-mail" }),
    ).toBeVisible();
  });
  it("shows the history with no address anywhere, and reads at 360px", async () => {
    await seedMessage("queued", { attempts: 0 });
    await seedMessage("sending");
    await seedMessage("retrying", { attempts: 2, error: "timeout" });
    await seedMessage("accepted", { accepted: true });
    await seedMessage("failed", {
      attempts: 5,
      error: "rate-limited",
      retryable: true,
    });
    const page = await open(360);
    const table = page.getByRole("table");
    for (const label of [
      "Na fila",
      "Enviando",
      "Tentando de novo",
      "Aceita",
      "Com falha",
    ])
      await ui(table.getByText(label, { exact: true })).toBeVisible();
    await ui(table.getByText("O provedor limitou os envios.")).toBeVisible();
    await ui(table.getByText("5 tentativas")).toBeVisible();
    await ui(page.getByText("Nenhum ainda")).toHaveCount(0);
    await expectNoOverflow(page);
    const html = await page.content();
    expect(html).not.toContain(participant.email);
    expect(await page.locator("main").innerText()).not.toContain("@");
    expect(await page.locator("main a[href^='mailto:']").count()).toBe(0);
    for (const secret of [e2e().runtimeUrl, new URL(e2e().runtimeUrl).password])
      expect(html).not.toContain(secret);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
  it("pauses and resumes through the screen, leaving both in the audit trail", async () => {
    const [paused, resumed] = await Promise.all([
      auditCount("email.paused"),
      auditCount("email.resumed"),
    ]);
    const page = await open();
    await ui(page.getByText("Fila ativa")).toBeVisible();
    await page.getByRole("button", { name: "Pausar envios" }).click();
    await ui(
      page.getByText(/Fila pausada desde .*nada está sendo enviado/u),
    ).toBeVisible();
    await ui(page.getByText("Fila pausada", { exact: true })).toBeVisible();
    expect(await auditCount("email.paused")).toBe(paused + 1);
    // What the screen says is what happened, and it survives a reload.
    await page.reload();
    const resume = page.getByRole("button", { name: "Retomar envios" });
    await resume.click();
    await ui(page.getByRole("button", { name: "Pausar envios" })).toBeVisible();
    await ui(page.getByText(/nada está sendo enviado/u)).toHaveCount(0);
    expect(await auditCount("email.resumed")).toBe(resumed + 1);
    await page.goto(`${e2e().origin}/admin/audit?action=email.paused`);
    await ui(page.getByText(/pausou a fila de e-mail/u).first()).toBeVisible();
    await page.goto(`${e2e().origin}/admin/audit?action=email.resumed`);
    await ui(page.getByText(/retomou a fila de e-mail/u).first()).toBeVisible();
  });
  it("repeats only what the provider certainly refused, after confirming", async () => {
    const refused = await seedMessage("failed", {
      attempts: 5,
      error: "rate-limited",
      retryable: true,
    });
    const uncertain = await seedMessage("failed", {
      attempts: 5,
      error: "timeout",
    });
    const retried = await auditCount("email.retried");
    const page = await open();
    await ui(page.getByText("1 falha pode ser repetida")).toBeVisible();
    const trigger = page.getByRole("button", { name: "Repetir falhas" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await ui(dialog.getByText(/certamente recusou/u)).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await ui(dialog).toHaveCount(0);
    expect((await stateOf(refused)).state).toBe("failed");
    await trigger.click();
    await dialog.getByRole("button", { name: "Repetir falhas" }).click();
    await ui(page.getByText("1 falha voltou para a fila.")).toBeVisible();
    await ui(trigger).toHaveCount(0);
    expect(await stateOf(refused)).toEqual({
      state: "queued",
      retryable: false,
    });
    expect((await stateOf(uncertain)).state).toBe("failed");
    expect(await auditCount("email.retried")).toBe(retried + 1);
    await ui(
      page.getByRole("table").getByText("Na fila", { exact: true }),
    ).toBeVisible();
    await ui(
      page.getByRole("table").getByText("O provedor limitou os envios."),
    ).toHaveCount(0);
  });
  it("hides the repeat action when every failure may have been accepted", async () => {
    await seedMessage("failed", { attempts: 5, error: "network" });
    const page = await open();
    await ui(page.getByRole("button", { name: "Repetir falhas" })).toHaveCount(
      0,
    );
    await ui(
      page.getByRole("table").getByText("Com falha", { exact: true }),
    ).toBeVisible();
  });
  it("cannot be opened or commanded by a participant", async () => {
    const cookie = participant.cookie;
    expect(
      (await request("/admin/email", "GET", undefined, cookie)).headers.get(
        "location",
      ),
    ).toBe("/app");
    expect(
      (await request("/api/admin/email", "GET", undefined, cookie)).status,
    ).toBe(403);
    expect(
      (await request("/api/admin/email", "POST", { action: "pause" }, cookie))
        .status,
    ).toBe(403);
    const { rows } = await superuser.query<{ paused: boolean }>(
      "SELECT paused FROM vintilha_jobs.email_control",
    );
    expect(rows[0]!.paused).toBe(false);
  });
});

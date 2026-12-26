import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import AxeBuilder from "@axe-core/playwright";
import {
  chromium,
  expect as browserExpect,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  type Locator,
} from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  inject,
} from "vitest";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";

export const e2e = () => inject("e2e");
export const ui = browserExpect.configure({ timeout: 15_000 });
export const wcag = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

export type Locale = "pt-BR" | "en";
export type Theme = "light" | "dark";
export interface Display {
  locale: Locale;
  theme: Theme;
  width: number;
  height?: number;
}
/**
 * Both languages, both themes and the three kinds of screen, each at least once. Multiplying them
 * costs four times as much and finds nothing new: what breaks a page is one of the three, not the mix.
 */
export const displays: readonly Display[] = [
  { locale: "pt-BR", theme: "light", width: 360 },
  { locale: "en", theme: "dark", width: 768 },
  { locale: "pt-BR", theme: "dark", width: 1440 },
];
export const displayName = ({ locale, theme, width }: Display) =>
  `${locale} ${theme} ${width}px`;

let browser: Browser;
let identityPool: Pool;
let keys: LocalKeyProvider;
let provisioner: EncryptedIdentityStore;
/** Opened during the running test, and closed when it ends. */
const owned = new Set<BrowserContext>();
/** Opened in a suite hook and used by many tests, which only add pages to them. */
const shared = new Set<BrowserContext>();
const testPages = new Set<Page>();
const problems = new WeakMap<Page, string[]>();
let insideTest = false;

function watch(page: Page) {
  const found: string[] = [];
  problems.set(page, found);
  if (insideTest) testPages.add(page);
  page.on("pageerror", (error) => found.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/iu.test(message.text()))
      found.push(message.text());
  });
}
async function track(context: BrowserContext) {
  (insideTest ? owned : shared).add(context);
  context.on("page", watch);
  return context;
}

/**
 * Call once at the top of a test file. Registers the browser, per-test cleanup, a capture of the
 * screen on failure, and the rule that an uncaught browser error fails the test that caused it.
 */
export function setupBrowser() {
  beforeAll(async () => {
    browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    });
    const env = e2e();
    identityPool = new Pool({ connectionString: env.migratorUrl, max: 1 });
    keys = await LocalKeyProvider.fromFile(env.keyPath);
    provisioner = new EncryptedIdentityStore(
      identityPool,
      new RecordEnvelope(keys),
      Buffer.from(env.indexKeyHex, "hex"),
      env.installationId,
    );
  });
  beforeEach(({ task, onTestFailed }) => {
    insideTest = true;
    onTestFailed(async () => {
      const directory = resolve("test-results/e2e/failures");
      await mkdir(directory, { recursive: true });
      const slug = task.name.replace(/[^\w-]+/gu, "-").slice(0, 120);
      let index = 0;
      for (const page of testPages) {
        const name = `${slug}-${index++}`;
        await page
          .screenshot({ path: resolve(directory, `${name}.png`) })
          .catch(() => undefined);
        console.error(`Failure capture: ${name}.png at ${page.url()}`);
      }
    });
  });
  afterEach(async () => {
    insideTest = false;
    const errors = [...testPages].flatMap((page) => problems.get(page) ?? []);
    await Promise.all([...testPages].map((page) => page.close()));
    testPages.clear();
    await Promise.all([...owned].map((context) => context.close()));
    owned.clear();
    expect(errors, "uncaught errors in the browser").toEqual([]);
  });
  afterAll(async () => {
    await Promise.all([...shared].map((context) => context.close()));
    shared.clear();
    await browser?.close();
    keys?.destroy();
    await identityPool?.end();
  });
}

export const openContext = async (
  options: BrowserContextOptions = {},
): Promise<BrowserContext> =>
  track(
    await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
      ...options,
    }),
  );

export interface Person {
  email: string;
  name: string;
  password: string;
  userId: string;
}
/** A person with their own tenant, so no test can see or disturb another test's data. */
export async function newPerson(
  options: {
    role?: "participant" | "administrator";
    mustChangePassword?: boolean;
  } = {},
): Promise<Person> {
  const id = randomUUID();
  const email = `person-${id}@synthetic.invalid`;
  const name = `Pessoa sintética ${id.slice(0, 8)}`;
  const password = `Synthetic-${randomBytes(12).toString("hex")}!`;
  const { userId } = await provisioner.provision(
    email,
    name,
    await hashPassword(password),
    { mustChangePassword: false, ...options },
  );
  return { email, name, password, userId };
}

/** Signs in through the API on this context; the browser pages share its cookies. */
export async function signIn(context: BrowserContext, person: Person) {
  const { origin } = e2e();
  const response = await context.request.post(
    `${origin}/api/auth/sign-in/email`,
    {
      headers: { Origin: origin },
      data: { email: person.email, password: person.password },
    },
  );
  expect(response.status()).toBe(200);
}

export async function signedInContext(options: BrowserContextOptions = {}) {
  const person = await newPerson();
  const context = await openContext(options);
  await signIn(context, person);
  return { person, context };
}
export async function signedIn(options: BrowserContextOptions = {}) {
  const session = await signedInContext(options);
  return { ...session, page: await session.context.newPage() };
}

/** Language by cookie and theme by the provider's own storage, before any page script runs. */
export async function applyDisplay(
  context: BrowserContext,
  page: Page,
  { locale, theme, width, height = 900 }: Display,
) {
  const { origin } = e2e();
  await context.addCookies([
    { name: "vintilha-locale", value: locale, url: origin },
  ]);
  const initialThemeKey = `vintilha-theme-initialized-${randomUUID()}`;
  await context.addInitScript(
    ({ value, key }) => {
      // It also runs on about:blank, where the browser denies storage.
      if (
        location.protocol.startsWith("http") &&
        !sessionStorage.getItem(key)
      ) {
        localStorage.setItem("vintilha-theme", value);
        sessionStorage.setItem(key, "true");
      }
    },
    { value: theme, key: initialThemeKey },
  );
  await page.setViewportSize({ width, height });
}

/** The opening balance of an account: a menu item on a phone, a button on a computer. */
export async function changeOpening(page: Page) {
  const menu = page.getByRole("button", { name: "Mais opções da conta" });
  const button = page.getByRole("button", { name: "Mudar saldo inicial" });
  await browserExpect(
    menu.or(button).filter({ visible: true }).first(),
  ).toBeVisible();
  if (await button.isVisible()) return button.click();
  await menu.click();
  await page.getByRole("menuitem", { name: "Mudar saldo inicial" }).click();
}

export const expectNoOverflow = async (page: Page, label = page.url()) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    `${label} overflows horizontally`,
  ).toBe(true);

/** A dialog ends where its content does; the room below it is only the padding. */
export const expectNoLeftover = async (dialog: Locator) =>
  expect(
    await dialog.evaluate((element) => {
      const body = element.querySelector("[data-dialog-body]")!;
      if (body.scrollHeight > body.clientHeight) return 0;
      const ends = [...body.querySelectorAll("*")]
        .filter((item) => !item.childElementCount && item.checkVisibility())
        .map((item) => item.getBoundingClientRect().bottom);
      return element.getBoundingClientRect().bottom - Math.max(...ends);
    }),
    "empty room below the content of the dialog",
  ).toBeLessThan(56);

export async function expectAccessible(page: Page, label = page.url()) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(wcag)
    .analyze();
  expect(
    violations.map(
      (violation) =>
        `${label}: ${violation.id} (${violation.nodes
          .slice(0, 3)
          .map((node) => `${node.target.join(" ")} ${node.html.slice(0, 160)}`)
          .join(", ")})`,
    ),
  ).toEqual([]);
}

/** Requests with the credentials and Origin a same-site page would send. */
export function api(context: BrowserContext) {
  const { origin } = e2e();
  const send =
    (method: "post" | "put" | "patch") =>
    async (path: string, data: unknown, status?: number) => {
      const response = await context.request[method](`${origin}${path}`, {
        headers: { Origin: origin },
        data: data as object,
      });
      expect(
        response.ok(),
        `${method} ${path} answered ${response.status()}: ${await response.text()}`,
      ).toBe(true);
      if (status) expect(response.status()).toBe(status);
      return response.json();
    };
  return { post: send("post"), put: send("put"), patch: send("patch") };
}

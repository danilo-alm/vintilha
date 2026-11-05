/**
 * Offline authoring utility, never imported by the application.
 * Creates its own disposable loopback PostgreSQL; ignores external DB inputs.
 * Requires a real production build for its Inter font bytes.
 * Run: npm run build, then node --import tsx scripts/capture-product.mts
 * Iterate without touching public/product: CAPTURE_OUTPUT=<dir> with optional
 * CAPTURE_SCREENS, CAPTURE_LOCALES, CAPTURE_THEMES and CAPTURE_SIZES (comma lists).
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool } from "pg";
import {
  chromium,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import sharp from "sharp";
import { hashPassword } from "better-auth/crypto";
import { migrateSyntheticDatabase } from "../src/adapters/postgres/migrate";
import { LocalKeyProvider } from "../src/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "../src/adapters/crypto/envelope";
import { EncryptedIdentityStore } from "../src/adapters/identity/encrypted-store";
import { todayInBrazil } from "../src/lib/brazil-date";
import {
  addMonths,
  daysInMonth,
  suggestCycle,
} from "../src/modules/cards/domain/card";

const data = JSON.parse(
  await readFile(resolve("artifacts/landing/synthetic-data.json"), "utf8"),
);
const image =
  "postgres:18.3-trixie@sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db";
const safeEnv: NodeJS.ProcessEnv = {
  ...Object.fromEntries(
    ["PATH", "HOME", "TMPDIR", "PLAYWRIGHT_CHANNEL"]
      .filter((name) => process.env[name])
      .map((name) => [name, process.env[name]]),
  ),
  NODE_ENV: "test",
};
function docker(args: string[], env: NodeJS.ProcessEnv = safeEnv) {
  const result = spawnSync("docker", args, { encoding: "utf8", env });
  if (result.status !== 0) throw Error("Disposable Docker operation failed");
  return result.stdout.trim();
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
type Locale = "pt-BR" | "en";
type Localized = string | Record<Locale, string>;
const locales: Locale[] = ["pt-BR", "en"];
const themes = ["light", "dark"];
// Native-density pixels: a capture is displayed smaller than its viewport, on
// screens of density 2 or 3, so density 1 images are visibly blurred.
const sizes = [
  { name: "desktop", suffix: "", width: 1280, height: 800, dpr: 2 },
  { name: "tablet", suffix: "-tablet", width: 768, height: 1024, dpr: 2 },
  { name: "mobile", suffix: "-mobile", width: 390, height: 844, dpr: 3 },
];
// Lossless keeps every text edge, and native-density interface pixels compress
// better this way than at quality 90. The smoothed reduction does not, so it stays lossy.
const encoding = {
  native: { lossless: true, effort: 6 },
  reduced: { quality: 90, smartSubsample: true, effort: 6 },
};
const selected = <T extends string>(name: string, all: readonly T[]) => {
  const chosen = process.env[name]?.split(",").filter(Boolean) as
    T[] | undefined;
  return chosen?.length
    ? all.filter((item) => chosen.includes(item))
    : [...all];
};
function captureScreens(seeded: Awaited<ReturnType<typeof seedTenant>>) {
  return [
    {
      id: "overview-private",
      route: "/app",
      example: seeded.examples.overview,
      hideValues: true,
    },
    { id: "overview", route: "/app", example: seeded.examples.overview },
    {
      id: "accounts",
      route: "/app/accounts",
      example: seeded.examples.account,
    },
    { id: "cards", route: "/app/cards", example: seeded.examples.card },
    {
      id: "card-detail",
      route: `/app/cards/${seeded.cardId}`,
      example: seeded.examples.charge,
    },
    {
      id: "transactions",
      route: "/app/transactions",
      example: seeded.examples.entry,
    },
    {
      id: "budgets",
      // The month just closed: on the first days of a month, budgets are almost empty.
      route: `/app/planning/budgets?month=${addMonths(todayInBrazil().slice(0, 7), -1)}`,
      example: seeded.examples.budget,
    },
    {
      id: "goals",
      route: "/app/planning/goals",
      example: seeded.examples.goal,
    },
    {
      id: "investments",
      route: "/app/investments",
      example: seeded.examples.asset,
    },
    { id: "review", route: "/app/review", example: seeded.examples.review },
  ] as { id: string; route: string; example: string; hideValues?: boolean }[];
}
/** Everything on screen, SVG included, that reads as money, a percentage or a chart axis. */
const financialTextOnScreen = (page: Page) =>
  page.evaluate(() => {
    const seen = new Set<string>();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || ["SCRIPT", "STYLE"].includes(parent.tagName)) continue;
      const box = parent.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const text = (node.textContent ?? "").trim();
      if (
        /R\$|US\$|\$\s?\d|\d+[.,]\d{2}\b|\d\s?%/u.test(text) ||
        (parent.closest("svg") && /\d/u.test(text))
      )
        seen.add(text);
    }
    return [...seen];
  });
/** Every chart container has drawn its SVG. Stability is confirmed by the screenshot loop. */
const waitForCharts = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll(".recharts-responsive-container")].every(
      (chart) => chart.querySelector("svg .recharts-surface, svg"),
    ),
  );
async function stableScreenshot(page: Page) {
  let previous: Buffer | undefined;
  for (let attempt = 0; attempt < 12; attempt++) {
    await wait(250);
    const shot = await page.screenshot({ animations: "disabled" });
    if (previous?.equals(shot)) return shot;
    previous = shot;
  }
  throw Error("Screen did not settle before capture");
}
async function seedTenant(
  context: BrowserContext,
  origin: string,
  locale: Locale,
) {
  const l = (value: Localized) =>
    typeof value === "string" ? value : value[locale];
  const today = todayInBrazil();
  // Dates are authored around the reference date and follow the real calendar,
  // because the application computes "this month" from today.
  const monthGap =
    (Number(today.slice(0, 4)) - Number(data.referenceDate.slice(0, 4))) * 12 +
    Number(today.slice(5, 7)) -
    Number(data.referenceDate.slice(5, 7));
  const shifted = (date: string) => {
    const cycle = addMonths(date.slice(0, 7), monthGap);
    const day = Math.min(Number(date.slice(8, 10)), daysInMonth(cycle));
    return `${cycle}-${String(day).padStart(2, "0")}`;
  };
  const dated = (month: string, day: number) =>
    shifted(`${month}-${String(day).padStart(2, "0")}`);
  const past = (date: string) => date <= today;
  const note = l(data.syntheticNote);
  const api = async (path: string, body?: unknown, method = "POST") => {
    const result = await context.request.fetch(origin + path, {
      method,
      headers: { Origin: origin },
      // Routes compile on first use in the development runtime.
      timeout: 180000,
      ...(body === undefined ? {} : { data: body }),
    });
    if (!result.ok())
      throw Error(
        `Synthetic setup failed: ${path} (${result.status()}) ${(await result.text()).slice(0, 300)}`,
      );
    return result.json();
  };
  const accounts: Record<string, { id: string; currency: string }> = {};
  for (const item of data.accounts) {
    const { account } = await api("/api/accounts", {
      nickname: l(item.nickname),
      institutionId: null,
      type: item.type,
      currency: item.currency,
      favorite: item.favorite,
    });
    accounts[item.key] = account;
    await api(
      `/api/accounts/${account.id}/balance`,
      {
        version: null,
        date: shifted(item.date),
        amount: item.amount,
        note,
      },
      "PUT",
    );
  }
  for (const rate of data.rates)
    await api("/api/ledger/rates", {
      currency: rate.currency,
      date: shifted(rate.date),
      rate: rate.rate,
      source: l(data.syntheticSource),
    });
  const labels: Record<string, string> = {};
  for (const item of data.categories) {
    const { label } = await api("/api/ledger/labels", {
      name: l(item.name),
      type: "category",
      icon: item.icon,
      parentId: null,
    });
    labels[item.key] = label.id;
  }
  for (const item of data.tags) {
    const { label } = await api("/api/ledger/labels", {
      name: l(item.name),
      type: "tag",
      parentId: null,
    });
    labels[item.key] = label.id;
  }
  const category = (key: string | null) => (key ? labels[key]! : null);
  const entry = (item: {
    kind: string;
    account: string;
    category?: string | null;
    amount: string;
    date: string;
    description: Localized;
    payee?: string;
    tags?: string[];
    destination?: string;
  }) =>
    api("/api/ledger/entries", {
      requestId: randomUUID(),
      details: {
        kind: item.kind,
        amount: item.amount,
        currency: accounts[item.account]!.currency,
        accountId: accounts[item.account]!.id,
        destinationAccountId: item.destination
          ? accounts[item.destination]!.id
          : null,
        date: item.date,
        destinationDate: item.destination ? item.date : null,
        description: l(item.description),
        payee: item.payee ?? "",
        notes: "",
        categoryId: category(item.category ?? null),
        tagIds: (item.tags ?? []).map((tag) => labels[tag]!),
        status: "posted",
      },
    });
  for (const series of data.entrySeries) {
    let turn = 0;
    for (const month of data.months)
      for (const day of series.days) {
        const amount = series.amounts[turn++ % series.amounts.length];
        const date = dated(month, day);
        if (past(date)) await entry({ ...series, amount, date });
      }
  }
  for (const item of data.entries) {
    const date = shifted(item.date);
    if (past(date)) await entry({ ...item, date });
  }
  for (const transfer of data.transferSeries)
    for (const month of data.months) {
      const date = dated(month, transfer.day);
      if (past(date))
        await entry({
          kind: "transfer",
          account: transfer.from,
          destination: transfer.to,
          amount: transfer.amount,
          date,
          description: transfer.description,
        });
    }
  for (const item of data.recurrences) {
    const { recurrence } = await api("/api/planning/recurrences", {
      name: l(item.name),
      kind: item.kind,
      amount: item.amount,
      amountType: item.amountType,
      unit: "month",
      interval: 1,
      startDate: shifted(item.startDate),
      endDate: null,
      accountId: accounts[item.account]!.id,
      categoryId: category(item.category),
      active: true,
    });
    for (const [index, amount] of item.paid.entries()) {
      const date = dated(
        data.months[index],
        Number(item.startDate.slice(8, 10)),
      );
      if (past(date))
        await api(`/api/planning/recurrences/${recurrence.id}/pay`, {
          requestId: randomUUID(),
          date,
          amount,
        });
    }
  }
  const cards: { id: string; key: string }[] = [];
  for (const item of data.cards) {
    const { card } = await api("/api/cards", {
      nickname: l(item.nickname),
      institutionId: null,
      last4: item.last4,
      product: l(item.product),
      closingDay: item.closingDay,
      dueDay: item.dueDay,
      creditLimit: item.creditLimit,
      payAccountId: accounts.main!.id,
      currency: "BRL",
    });
    cards.push({ id: card.id, key: item.key });
    const charge = async (details: {
      kind?: string;
      date: string;
      description: Localized;
      merchant: string;
      amount: string;
      installments?: number;
      category?: string | null;
      refundOf?: string;
    }) => {
      const { charge: created } = await api(`/api/cards/${card.id}/charges`, {
        requestId: randomUUID(),
        details: {
          kind: details.kind ?? "purchase",
          date: details.date,
          description: l(details.description),
          merchant: details.merchant,
          amount: details.amount,
          installments: details.installments ?? 1,
          installmentNumber: null,
          firstCycle: suggestCycle(card, details.date),
          categoryId: category(details.category ?? null),
          refundOf: details.refundOf ?? null,
        },
      });
      return created.id as string;
    };
    for (const series of item.chargeSeries) {
      let turn = 0;
      for (const month of data.months)
        for (const day of series.days) {
          const amount = series.amounts[turn++ % series.amounts.length];
          const date = dated(month, day);
          if (past(date)) await charge({ ...series, amount, date });
        }
    }
    const charges: Record<string, string> = {};
    for (const one of item.charges) {
      const date = shifted(one.date);
      if (!past(date)) continue;
      const id = await charge({ ...one, date });
      if (one.key) charges[one.key] = id;
    }
    for (const refund of item.refunds ?? []) {
      const date = shifted(refund.date);
      if (past(date))
        await charge({
          ...refund,
          date,
          kind: "refund",
          refundOf: charges[refund.of],
        });
    }
    // Invoices already due are paid from the everyday account: cash, never consumption.
    const { invoices } = await api(`/api/cards/${card.id}`, undefined, "GET");
    for (const invoice of invoices)
      if (invoice.due < today && Number(invoice.outstanding) > 0)
        await api(`/api/cards/${card.id}/payments`, {
          requestId: randomUUID(),
          cycle: invoice.cycle,
          accountId: accounts.main!.id,
          date: invoice.due,
          amount: invoice.outstanding,
        });
  }
  for (const item of data.budgets)
    await api("/api/planning/budgets", {
      name: l(item.name),
      categoryId: category(item.category),
      limit: item.limit,
      startMonth: shifted(`${data.months[0]}-01`).slice(0, 7),
      carryOver: "reset",
      cardBase: "consumption",
      alertPercent: item.alertPercent,
    });
  for (const item of data.goals) {
    const { goal } = await api("/api/planning/goals", {
      kind: item.kind,
      name: l(item.name),
      target: item.target,
      deadline: item.deadline && shifted(item.deadline),
      priority: item.priority,
      accountId: accounts[item.account]!.id,
      categoryId: category(item.category),
      emergencyMonths: item.emergencyMonths,
      essentialCategoryIds: item.essentialCategories.map(
        (key: string) => labels[key]!,
      ),
      essentialMonthly: null,
    });
    let version = goal.version;
    for (const [index, amount] of item.contributions.entries()) {
      const date = dated(data.months[index], 9);
      if (!past(date)) continue;
      const result = await api(
        `/api/planning/goals/${goal.id}`,
        {
          action: "contribute",
          version,
          requestId: randomUUID(),
          date,
          amount,
          note,
        },
        "PATCH",
      );
      version = result.goal.version;
    }
  }
  for (const item of data.assets) {
    const { asset } = await api("/api/investments/assets", {
      name: l(item.name),
      ticker: null,
      assetClass: item.assetClass,
      listed: false,
      currency: "BRL",
    });
    for (const [date, quantity, unitPrice, type] of item.operations) {
      await api("/api/investments/operations", {
        assetId: asset.id,
        accountId: accounts.broker!.id,
        type: type ?? "buy",
        date: shifted(date),
        quantity,
        unitPrice,
        costs: "0.00",
        note,
      });
      // Time-weighted return needs a valuation on each operation date.
      await api("/api/investments/quotes", {
        assetId: asset.id,
        date: shifted(date),
        price: unitPrice,
        nature: "manual",
        source: l(data.syntheticSource),
      });
    }
    for (const [index, price] of item.quotes.entries())
      await api("/api/investments/quotes", {
        assetId: asset.id,
        date: dated(data.months[index], 28),
        price,
        nature: "manual",
        source: l(data.syntheticSource),
      });
    for (const [date, unitValue] of item.incomes) {
      const eligible = item.operations
        .filter(([operation, , , type]: string[]) => operation! < date && !type)
        .reduce(
          (sum: number, [, quantity]: string[]) => sum + Number(quantity),
          0,
        );
      await api("/api/investments/incomes", {
        assetId: asset.id,
        kind: "yield",
        status: "received",
        date: shifted(date),
        rightsDate: null,
        entryMode: "per-unit",
        unitValue,
        total: null,
        gross: false,
        eligibleQuantity: String(eligible),
        quantityBasis: "declared",
        accountId: accounts.broker!.id,
        note,
      });
    }
  }
  for (const item of data.netWorthItems)
    await api("/api/investments/items", {
      side: item.side,
      kind: item.kind,
      name: l(item.name),
      value: item.value,
      valueDate: shifted(item.valueDate),
      principal: item.principal,
      note,
      ...(item.debt
        ? { debt: { ...item.debt, nextDue: shifted(item.debt.nextDue) } }
        : {}),
    });
  await api("/api/imports", {
    requestId: randomUUID(),
    decisions: [],
    format: "csv",
    fileName: data.import.fileName,
    content: [
      "data;descricao;valor",
      ...data.import.rows.map(
        ([date, description, amount]: [string, Localized, string]) =>
          `${/^\d{4}-/u.test(date) ? shifted(date) : date};${l(description)};${amount}`,
      ),
    ].join("\n"),
    target: { type: "account", id: accounts[data.import.account]!.id },
    options: {
      hasHeader: true,
      delimiter: ";",
      dateFormat: "yyyy-mm-dd",
      decimalSeparator: ".",
      mapping: { date: 0, description: 1, amount: 2 },
    },
  });
  return {
    cardId: cards[0]!.id,
    examples: {
      overview: l(data.cards[0].nickname),
      account: l(data.accounts[0].nickname),
      card: l(data.cards[0].nickname),
      charge: l(data.cards[0].nickname),
      entry: l(data.entrySeries[2].description),
      budget: l(data.budgets[1].name),
      goal: l(data.goals[1].name),
      asset: l(data.assets[0].name),
      review: l(data.import.rows[0][1]),
    },
  };
}
let container: string | undefined;
let server: ReturnType<typeof spawn> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let admin: Pool | undefined;
let migrator: Pool | undefined;
let keys: LocalKeyProvider | undefined;
const directory = await mkdtemp(join(tmpdir(), "vintilha-product-capture-"));
try {
  let buildId: string;
  try {
    buildId = (await readFile(resolve(".next/BUILD_ID"), "utf8")).trim();
    if (!buildId) throw Error();
  } catch {
    throw Error("Run npm run build with the real Inter font before capturing");
  }
  const password = randomBytes(32).toString("hex");
  container = docker(
    [
      "run",
      "--rm",
      "--detach",
      "--tmpfs",
      "/var/lib/postgresql",
      "--publish",
      "127.0.0.1::5432",
      "--env",
      "POSTGRES_PASSWORD",
      "--env",
      "POSTGRES_DB=vintilha_synthetic",
      image,
    ],
    { ...safeEnv, POSTGRES_PASSWORD: password },
  );
  const port = docker(["port", container, "5432/tcp"]).split(":").at(-1);
  if (!/^\d+$/u.test(port ?? "")) throw Error("No isolated database port");
  let postgresReady = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const probe = spawnSync(
      "docker",
      [
        "exec",
        container,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
        "-d",
        "vintilha_synthetic",
      ],
      { stdio: "ignore", env: safeEnv },
    );
    if (probe.status === 0) {
      postgresReady = true;
      break;
    }
    await wait(500);
  }
  if (!postgresReady) throw Error("Disposable PostgreSQL not ready");
  const adminUrl = new URL(
    `postgresql://postgres:${password}@127.0.0.1:${port}/vintilha_synthetic`,
  );
  admin = new Pool({ connectionString: adminUrl.toString(), max: 1 });
  let migratorUrl = "",
    runtimeUrl = "";
  for (const role of ["vintilha_migrator", "vintilha_web", "vintilha_worker"]) {
    const secret = randomBytes(32).toString("hex");
    const { rows } = await admin.query(
      "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) AS ddl",
      [role, secret],
    );
    await admin.query(rows[0].ddl);
    const url = new URL(adminUrl);
    url.username = role;
    url.password = secret;
    if (role === "vintilha_migrator") migratorUrl = url.toString();
    if (role === "vintilha_web") runtimeUrl = url.toString();
  }
  await admin.query(
    "REVOKE ALL ON DATABASE vintilha_synthetic FROM PUBLIC; GRANT CONNECT ON DATABASE vintilha_synthetic TO vintilha_migrator,vintilha_web,vintilha_worker; GRANT CREATE ON DATABASE vintilha_synthetic TO vintilha_migrator; REVOKE ALL ON SCHEMA public FROM PUBLIC",
  );
  await migrateSyntheticDatabase(
    {
      DATABASE_MIGRATIONS_URL: migratorUrl,
      VINTILHA_SYNTHETIC_DATABASE: "true",
      NODE_ENV: "test",
      VINTILHA_E2E_LOCAL_INTER: "true",
    },
    resolve("migrations"),
  );
  const kekPath = join(directory, "kek"),
    indexPath = join(directory, "index");
  const indexKey = randomBytes(32),
    installationId = randomUUID();
  await writeFile(kekPath, randomBytes(32), { mode: 0o600 });
  await writeFile(indexPath, indexKey, { mode: 0o600 });
  keys = await LocalKeyProvider.fromFile(kekPath);
  migrator = new Pool({ connectionString: migratorUrl, max: 1 });
  const store = new EncryptedIdentityStore(
    migrator,
    new RecordEnvelope(keys),
    indexKey,
    installationId,
  );
  const loginPassword = randomBytes(32).toString("hex");
  // One tenant per locale, so the English captures show English records too.
  // Dedicated fixtures with initial password setup complete, as in integration tests.
  const passwordHash = await hashPassword(loginPassword);
  for (const locale of locales) {
    const tenant = data.tenants[locale];
    await store.provision(tenant.email, tenant.displayName, passwordHash, {
      mustChangePassword: false,
    });
  }
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const address = probe.address();
  if (!address || typeof address === "string")
    throw Error("No capture server port");
  const webPort = address.port;
  await new Promise<void>((done, reject) =>
    probe.close((error) => (error ? reject(error) : done())),
  );
  const origin = `http://127.0.0.1:${webPort}`;
  server = spawn(process.execPath, ["scripts/e2e-server.mjs"], {
    env: {
      ...safeEnv,
      NODE_ENV: "test",
      PLAYWRIGHT_PORT: String(webPort),
      VINTILHA_APP_ENABLED: "true",
      VINTILHA_E2E_LOCAL_INTER: "true",
      APP_URL: origin,
      DATABASE_URL: runtimeUrl,
      AUTH_SECRET: randomBytes(32).toString("hex"),
      ENCRYPTION_KEY_PROVIDER: "local",
      LOCAL_KEK_PATH: kekPath,
      AUTH_INDEX_KEY_PATH: indexPath,
      INSTALLATION_ID: installationId,
    },
    stdio: "ignore",
  });
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) break;
    try {
      if ((await fetch(`${origin}/login`)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await wait(500);
  }
  if (!ready) throw Error("Capture server did not start");
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
  });
  const output = process.env.CAPTURE_OUTPUT
    ? resolve(process.env.CAPTURE_OUTPUT)
    : resolve("public/product");
  const partial = Boolean(process.env.CAPTURE_OUTPUT);
  await mkdir(output, { recursive: true });
  if (!partial)
    for (const name of await readdir(output))
      if (name.endsWith(".webp")) await rm(join(output, name));
  const captures: Record<string, unknown>[] = [];
  const errors: string[] = [];
  const consoleErrors = new Set<string>();
  for (const locale of selected("CAPTURE_LOCALES", locales)) {
    const tenant = data.tenants[locale];
    const base = await browser.newContext();
    const login = await base.request.post(`${origin}/api/auth/sign-in/email`, {
      headers: { Origin: origin },
      data: { email: tenant.email, password: loginPassword },
    });
    if (!login.ok()) throw Error("Synthetic login failed");
    const seeded = await seedTenant(base, origin, locale);
    const session = await base.storageState();
    await base.close();
    const screens = captureScreens(seeded);
    for (const theme of selected("CAPTURE_THEMES", themes))
      for (const size of selected(
        "CAPTURE_SIZES",
        sizes.map((item) => item.name),
      ).map((name) => sizes.find((item) => item.name === name)!)) {
        const context = await browser.newContext({
          storageState: session,
          viewport: { width: size.width, height: size.height },
          deviceScaleFactor: size.dpr,
          reducedMotion: "reduce",
        });
        await context.addCookies([
          { name: "vintilha-locale", value: locale, url: origin },
        ]);
        await context.addInitScript(
          (value) => localStorage.setItem("vintilha-theme", value),
          theme,
        );
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error") consoleErrors.add(message.text());
        });
        for (const screen of screens.filter((item) =>
          selected(
            "CAPTURE_SCREENS",
            screens.map((entry) => entry.id),
          ).includes(item.id),
        )) {
          await page.goto(origin + screen.route);
          await expect(page.locator("h1").first()).toBeVisible({
            timeout: 60000,
          });
          await expect(page.locator("[data-page-skeleton]")).toHaveCount(0, {
            timeout: 60000,
          });
          await expect(
            page
              .getByText(screen.example, { exact: true })
              .locator("visible=true")
              .first(),
          ).toBeVisible({ timeout: 60000 });
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await expect(page.locator("html")).toHaveClass(new RegExp(theme));
          await page.evaluate(() => document.fonts.ready);
          const font = await page.evaluate(() => ({
            loaded: [...document.fonts].some(
              (face) =>
                face.family.replace(/["']/g, "") === "Inter" &&
                face.status === "loaded",
            ),
            used: /^["']?Inter["']?(?:,|$)/.test(
              getComputedStyle(document.body).fontFamily,
            ),
          }));
          if (!font.loaded || !font.used)
            throw Error(
              "Real compiled Inter must be loaded and applied before capture",
            );
          await page.waitForFunction(
            () => document.querySelector("[data-navigating]") === null,
          );
          await waitForCharts(page);
          const privacy = page.getByRole("button", {
            name: locale === "en" ? "Hide amounts" : "Ocultar valores",
            exact: true,
          });
          if (screen.hideValues) {
            // The product's own control: nothing is masked by CSS or pixel edits.
            await privacy.click();
            await expect(privacy).toHaveAttribute("aria-pressed", "true");
            const leaks = await financialTextOnScreen(page);
            if (leaks.length)
              throw Error(
                `Hero capture shows financial text: ${leaks.join(" | ")}`,
              );
          }
          await page.evaluate(() => window.scrollTo(0, 0));
          await expect(page.locator("[data-page-skeleton]")).toHaveCount(0);
          if (
            !(await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ))
          )
            throw Error(
              `Capture overflow: ${screen.id}/${locale}/${theme}/${size.width}`,
            );
          const overlay = await page.evaluate(() =>
            [...document.querySelectorAll("nextjs-portal")]
              .flatMap((portal) => [
                ...(portal.shadowRoot?.querySelectorAll("*") ?? []),
              ])
              .filter((node) => !["STYLE", "SCRIPT"].includes(node.tagName))
              .map((node) => {
                const box = node.getBoundingClientRect();
                return box.width > 0 && box.height > 0 ? node.tagName : "";
              })
              .filter(Boolean),
          );
          if (overlay.length)
            throw Error(
              `Next development overlay visible on ${screen.id}/${locale}/${theme}/${size.width}: ${overlay.join(",")}`,
            );
          const shot = await stableScreenshot(page);
          const stem = `${screen.id}-${locale}-${theme}`;
          const write = async (suffix: string, pixels: Buffer, dpr: number) => {
            const filename = `${stem}${suffix}.webp`;
            const encoded = await sharp(pixels)
              .webp(encoding[dpr === 1 ? "reduced" : "native"])
              .toBuffer();
            await writeFile(join(output, filename), encoded);
            if (partial)
              await writeFile(join(output, `${stem}${suffix}.png`), pixels);
            const { width, height } = await sharp(encoded).metadata();
            captures.push({
              filename,
              screen: screen.id,
              locale,
              theme,
              viewport: { width: size.width, height: size.height },
              dpr,
              width,
              height,
              bytes: encoded.length,
              sha256: createHash("sha256").update(encoded).digest("hex"),
            });
            console.log(`Captured ${filename} (${encoded.length} bytes)`);
          };
          await write(size.suffix, shot, size.dpr);
          if (size.name === "desktop")
            await write(
              "-1280",
              await sharp(shot)
                .resize({ width: size.width, kernel: "lanczos3" })
                .png()
                .toBuffer(),
              1,
            );
          if (screen.hideValues) {
            await privacy.click();
            await expect(privacy).toHaveAttribute("aria-pressed", "false");
          }
        }
        await context.close();
      }
  }
  if (errors.length)
    throw Error(`Browser reported ${errors.length} JavaScript errors`);
  if (consoleErrors.size)
    throw Error(
      `Browser console reported ${consoleErrors.size} errors; review before publishing captures: ${[...consoleErrors].join(" | ")}`,
    );
  if (!partial)
    await writeFile(
      resolve("artifacts/landing/captures.json"),
      JSON.stringify(
        {
          classification: data.classification,
          capturedOn: todayInBrazil(),
          sourceProductionBuild: buildId,
          font: "Inter; exact production WOFF2 transported with next/font/local in the temporary development snapshot",
          encoding,
          captures,
        },
        null,
        2,
      ) + "\n",
    );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Synthetic capture failed",
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise<void>((done) =>
      server!.once("exit", () => done()),
    );
    server.kill("SIGTERM");
    await stopped;
  }
  keys?.destroy();
  await migrator?.end();
  await admin?.end();
  await rm(directory, { recursive: true, force: true });
  if (container) docker(["rm", "--force", container]);
}

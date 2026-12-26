/**
 * Offline authoring utility, never imported by the application.
 * Creates its own disposable loopback PostgreSQL; ignores external DB inputs.
 * The development server downloads IBM Plex Sans, as the build does: run it online.
 * Run: npm run capture:landing
 * It replaces the images and both manifests, then lists any amount in `Landing.screens` (the images'
 * alternative text, in both catalogs) that the screens no longer show.
 * Iterate without touching public/product: CAPTURE_OUTPUT=<dir> with optional
 * CAPTURE_SCREENS, CAPTURE_LOCALES, CAPTURE_THEMES and CAPTURE_SIZES (comma lists).
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  copyFile,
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
  type Locator,
  type Page,
} from "@playwright/test";
import { format } from "prettier";
import sharp from "sharp";
import { hashPassword } from "better-auth/crypto";
import { migrateSyntheticDatabase } from "../src/adapters/postgres/migrate";
import { LocalKeyProvider } from "../src/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "../src/adapters/crypto/envelope";
import { EncryptedIdentityStore } from "../src/adapters/identity/encrypted-store";
import en from "../src/messages/en.json";
import pt from "../src/messages/pt-BR.json";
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
const descriptions: Record<Locale, Record<string, string>> = {
  "pt-BR": pt.Landing.screens,
  en: en.Landing.screens,
};
/** Amounts compare by what is read, whatever the kind of space or hyphenation of the markup. */
const figures = (text: string) => text.replace(/\s/gu, "");
const themes = ["light", "dark"];
// Each picture is captured close to the width the page shows it, so its text keeps the product's own
// size. `column` and `long` are tall enough for the bottom navigation never to cover a component;
// `device` is what fits a phone's screen, with both bars in place.
const viewports = {
  desktop: { width: 1440, height: 1395, dpr: 2 },
  // What a computer's screen shows at once.
  screen: { width: 1440, height: 960, dpr: 2 },
  column: { width: 820, height: 2600, dpr: 2 },
  device: { width: 390, height: 844, dpr: 2.25 },
  long: { width: 390, height: 3200, dpr: 3 },
} as const;
const sizes = ["wide", "phone"] as const;
// Lossless keeps every text edge, and native-density interface pixels compress better this way.
const encoding = { lossless: true, effort: 6 };
const selected = <T extends string>(name: string, all: readonly T[]) => {
  const chosen = process.env[name]?.split(",").filter(Boolean) as
    T[] | undefined;
  return chosen?.length
    ? all.filter((item) => chosen.includes(item))
    : [...all];
};
interface Screen {
  id: string;
  size: (typeof sizes)[number];
  viewport: keyof typeof viewports;
  route: string;
  /** The components in the picture. */
  parts: (page: Page) => Locator[];
  /** The whole screen instead of only its parts: `parts` is then what has to be on it. */
  whole?: boolean;
  /** What a whole screen is scrolled to, just below its bar. */
  from?: (page: Page) => Locator;
  /** Pixels at the sides and above and below the parts, when they are not a whole card. */
  pad?: [number, number];
  /** Measures the balance line, which the page continues. */
  trail?: boolean;
}
/** The parts of the application the landing shows, each by its own heading or list. */
function captureScreens(
  seeded: Awaited<ReturnType<typeof seedTenant>>,
): Screen[] {
  const panel = (page: Page, name: RegExp) =>
    page
      .locator("main [data-slot=card]")
      .filter({ has: page.getByRole("heading", { name }) })
      .first();
  const section = (page: Page, name: RegExp) =>
    page
      .locator("section", { has: page.getByRole("heading", { name }) })
      .first();
  const anchor = (page: Page) => page.locator("main [data-anchor]").first();
  const lastMonth = addMonths(todayInBrazil().slice(0, 7), -1);
  const both = (
    screen: Omit<Screen, "size" | "viewport">,
    phone: Partial<Screen> = {},
    wide: Partial<Screen> = {},
  ): Screen[] => [
    { ...screen, size: "wide", viewport: "column", ...wide },
    { ...screen, size: "phone", viewport: "long", ...phone },
  ];
  const portfolio = /^(Evolução da carteira|Portfolio over time)/u;
  return [
    {
      id: "overview",
      size: "wide",
      viewport: "screen",
      route: "/app",
      parts: (page) => [page.locator("main")],
      whole: true,
    },
    {
      id: "home",
      size: "phone",
      viewport: "device",
      route: "/app",
      parts: (page) => [anchor(page)],
      whole: true,
      trail: true,
    },
    {
      id: "next",
      size: "phone",
      viewport: "device",
      route: "/app",
      parts: (page) => [page.locator("main")],
      whole: true,
      from: (page) =>
        page
          .locator("main")
          .getByRole("heading", { name: /^(O que vem agora|Coming up)/u })
          .first(),
    },
    {
      id: "review",
      size: "phone",
      viewport: "long",
      route: "/app/review",
      parts: (page) => [
        section(page, /^(Possíveis duplicados|Possible duplicates)/u),
        section(page, /^(Possíveis transferências|Possible transfers)/u),
      ],
    },
    ...both({
      id: "budgets",
      // The month just closed: it belongs to what already happened.
      route: `/app/planning/budgets?month=${lastMonth}`,
      parts: (page) => [panel(page, /^(Por categoria|By category)/u)],
    }),
    ...both({
      id: "portfolio",
      route: "/app/investments",
      parts: (page) => [panel(page, portfolio)],
    }),
    ...both(
      {
        id: "calendar",
        route: "/app/planning/agenda?view=calendar",
        // The weeks and their days, without the note below them.
        parts: (page) => [
          page
            .locator("main [data-slot=card]")
            .filter({ has: page.getByRole("grid") })
            .getByRole("heading")
            .first(),
          page.locator("main").getByRole("grid"),
        ],
        pad: [16, 10],
      },
      {},
      { viewport: "desktop" },
    ),
    ...both(
      {
        id: "cards",
        route: "/app/cards",
        parts: (page) => [anchor(page)],
      },
      {},
      { viewport: "desktop" },
    ),
    {
      // The trip alone, which is what the question asks about.
      id: "goals",
      size: "phone",
      viewport: "long",
      route: "/app/planning/goals",
      parts: (page) => [
        page
          .locator("main [data-slot=card] li")
          .filter({ hasText: seeded.examples.goal })
          .first(),
      ],
      // Inside the lines that separate it from the goals around it.
      pad: [16, -2],
    },
    ...both({
      id: "projection",
      route: "/app/planning/projection",
      parts: (page) => [anchor(page)],
    }),
  ];
}
/**
 * Where the balance line of a screen starts and ends, as parts of the picture's height: the page
 * continues it to both edges of the window.
 */
const trailEnds = (page: Page, clip: Clip) =>
  page.evaluate(
    ({ y, height }) =>
      [
        { name: "done", end: 0 },
        { name: "plan", end: 1 },
      ].map(({ name, end }) => {
        const line = document.querySelector<SVGPathElement>(
          `main [data-anchor] [data-trail=${name}]`,
        )!;
        const point = line
          .getPointAtLength(end * line.getTotalLength())
          .matrixTransform(line.getScreenCTM()!);
        return Math.round(((point.y - y) / height) * 1e5) / 1e5;
      }),
    clip,
  );
/** Every chart container has drawn its SVG. Stability is confirmed by the screenshot loop. */
const waitForCharts = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll(".recharts-responsive-container")]
      // Below the desktop width the overview shows one chart at a time.
      .filter((chart) => chart.getBoundingClientRect().width > 0)
      .every((chart) => chart.querySelector("svg .recharts-surface, svg")),
  );
async function stableScreenshot(page: Page, clip: Clip) {
  let previous: Buffer | undefined;
  for (let attempt = 0; attempt < 40; attempt++) {
    await wait(250);
    const shot = await page.screenshot({ animations: "disabled", clip });
    if (previous?.equals(shot)) return shot;
    previous = shot;
  }
  throw Error("Screen did not settle before capture");
}
type Clip = { x: number; y: number; width: number; height: number };
/** The smallest whole-pixel rectangle around the given parts. */
async function around(
  parts: Locator[],
  [side, end]: [number, number] = [0, 0],
): Promise<Clip> {
  const boxes = await Promise.all(
    parts.map(async (part) => {
      const box = await part.boundingBox();
      if (!box) throw Error("Capture target is not on screen");
      return box;
    }),
  );
  const x = Math.floor(Math.min(...boxes.map((box) => box.x)) - side);
  const y = Math.floor(Math.min(...boxes.map((box) => box.y)) - end);
  return {
    x,
    y,
    width:
      Math.ceil(Math.max(...boxes.map((box) => box.x + box.width)) + side) - x,
    height:
      Math.ceil(Math.max(...boxes.map((box) => box.y + box.height)) + end) - y,
  };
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
    examples: { goal: l(data.goals[1].name) },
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
  const partial = Boolean(process.env.CAPTURE_OUTPUT);
  // The published images are only replaced once every one of them is ready.
  const output = process.env.CAPTURE_OUTPUT
    ? resolve(process.env.CAPTURE_OUTPUT)
    : join(directory, "captures");
  await mkdir(output, { recursive: true });
  const captures: {
    filename: string;
    screen: string;
    locale: Locale;
    theme: string;
    size: string;
    viewport: { width: number; height: number };
    dpr: number;
    width: number;
    height: number;
    bytes: number;
    trail?: number[];
    sha256: string;
  }[] = [];
  const errors: string[] = [];
  const consoleErrors = new Set<string>();
  const stale = new Set<string>();
  const captureLocale = async (locale: Locale) => {
    const tenant = data.tenants[locale];
    const base = await browser!.newContext();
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
      for (const [name, viewport] of Object.entries(viewports)) {
        const chosen = screens.filter(
          (item) =>
            item.viewport === name &&
            selected("CAPTURE_SIZES", sizes).includes(item.size) &&
            selected(
              "CAPTURE_SCREENS",
              screens.map((entry) => entry.id),
            ).includes(item.id),
        );
        if (!chosen.length) continue;
        const context = await browser!.newContext({
          storageState: session,
          viewport: { width: viewport.width, height: viewport.height },
          deviceScaleFactor: viewport.dpr,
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
        for (const screen of chosen) {
          await page.goto(origin + screen.route);
          await expect(page.locator("h1").first()).toBeVisible({
            timeout: 60000,
          });
          await expect(page.locator("[data-page-skeleton]")).toHaveCount(0, {
            timeout: 60000,
          });
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await expect(page.locator("html")).toHaveClass(new RegExp(theme));
          await page.evaluate(() => document.fonts.ready);
          const font = await page.evaluate(
            () => getComputedStyle(document.body).fontFamily,
          );
          if (
            !/IBM Plex Sans/u.test(font) ||
            !(await page.evaluate(() =>
              [...document.fonts].some(
                (face) =>
                  face.family.includes("IBM Plex Sans") &&
                  !face.family.includes("Fallback") &&
                  face.status === "loaded",
              ),
            ))
          )
            throw Error(`IBM Plex Sans must be loaded before capture: ${font}`);
          await page.waitForFunction(
            () => document.querySelector("[data-navigating]") === null,
          );
          await waitForCharts(page);
          for (const part of screen.parts(page))
            await expect(part).toBeVisible({ timeout: 60000 });
          await page.evaluate(() => window.scrollTo(0, 0));
          await expect(page.locator("[data-page-skeleton]")).toHaveCount(0);
          if (
            !(await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ))
          )
            throw Error(
              `Capture overflow: ${screen.id}/${locale}/${theme}/${name}`,
            );
          // Next's development toast is not part of the product. A suggestion
          // ("Insight") is only kept out of the picture; an "Issue" stops here.
          const issues = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("nextjs-portal")]
              .map((portal) => {
                const nodes = [
                  ...(portal.shadowRoot?.querySelectorAll("*") ?? []),
                ];
                const text = nodes
                  .filter(
                    (node) =>
                      !["STYLE", "SCRIPT"].includes(node.tagName) &&
                      !node.childElementCount &&
                      node.getBoundingClientRect().width > 0,
                  )
                  .map((node) => node.textContent)
                  .join(" ");
                portal.style.display = "none";
                return text;
              })
              .filter((text) => /issue|error/iu.test(text)),
          );
          if (issues.length)
            throw Error(
              `Next reported an issue on ${screen.id}/${locale}/${theme}/${name}: ${issues.join(" | ")}`,
            );
          // What surrounds the component takes the page's colour, as on the landing.
          if (!screen.whole)
            for (const part of screen.parts(page))
              await part.evaluate((node) => {
                for (
                  let around = node.parentElement;
                  around && around !== document.body;
                  around = around.parentElement
                )
                  // A card around the parts is part of the picture.
                  if (around.dataset.slot !== "card")
                    around.style.backgroundColor = "transparent";
              });
          await screen.from?.(page).evaluate((node) => {
            const bar = document.querySelector("header")!.offsetHeight;
            // The heading stands inside its card.
            window.scrollTo(0, node.getBoundingClientRect().top - bar - 28);
          });
          const clip = screen.whole
            ? {
                x: 0,
                y: 0,
                // Without the space the page keeps for its scrollbar.
                width: await page.evaluate(() => document.body.offsetWidth),
                height: viewport.height,
              }
            : await around(screen.parts(page), screen.pad);
          const shot = await stableScreenshot(page, clip);
          const seen = (
            await Promise.all(
              screen.parts(page).map((part) => part.innerText()),
            )
          ).join(" ");
          for (const [amount] of (
            descriptions[locale][screen.id] ?? ""
          ).matchAll(/R\$\s?[\d.,]+[.,]\d{2}/gu))
            if (!figures(seen).includes(figures(amount)))
              stale.add(`${locale} ${screen.id}: ${amount}`);
          const filename = `${screen.id}-${locale}-${theme}-${screen.size}.webp`;
          const encoded = await sharp(shot).webp(encoding).toBuffer();
          await writeFile(join(output, filename), encoded);
          const { width, height } = await sharp(encoded).metadata();
          captures.push({
            filename,
            screen: screen.id,
            locale,
            theme,
            size: screen.size,
            viewport: { width: viewport.width, height: viewport.height },
            dpr: viewport.dpr,
            width,
            height,
            bytes: encoded.length,
            ...(screen.trail && { trail: await trailEnds(page, clip) }),
            sha256: createHash("sha256").update(encoded).digest("hex"),
          });
          console.log(`Captured ${filename} (${encoded.length} bytes)`);
        }
        await context.close();
      }
  };
  // Side by side: each language has its own tenant and its own session.
  await Promise.all(selected("CAPTURE_LOCALES", locales).map(captureLocale));
  if (errors.length)
    throw Error(`Browser reported ${errors.length} JavaScript errors`);
  if (consoleErrors.size)
    throw Error(
      `Browser console reported ${consoleErrors.size} errors; review before publishing captures: ${[...consoleErrors].join(" | ")}`,
    );
  // The languages finish in any order; the files keep one.
  captures.sort((a, b) => a.filename.localeCompare(b.filename));
  if (!partial) {
    const published = resolve("public/product");
    for (const name of await readdir(published))
      if (name.endsWith(".webp")) await rm(join(published, name));
    for (const { filename } of captures)
      await copyFile(join(output, filename), join(published, filename));
    await writeFile(
      resolve("artifacts/landing/captures.json"),
      JSON.stringify(
        {
          classification: data.classification,
          capturedOn: todayInBrazil(),
          font: "IBM Plex Sans",
          encoding,
          captures,
        },
        null,
        2,
      ) + "\n",
    );
    // What the page needs to reserve each image's space before it loads, and to meet its trail.
    const spaces: Record<string, number[]> = {};
    for (const item of captures)
      spaces[`${item.screen}-${item.locale}-${item.theme}-${item.size}`] = [
        item.width,
        item.height,
        ...(item.trail ?? []),
      ];
    await writeFile(
      resolve("src/components/landing/captures.json"),
      await format(JSON.stringify(spaces), { parser: "json" }),
    );
  }
  if (stale.size)
    throw Error(
      `Images saved. Update Landing.screens in both catalogs; no longer on screen: ${[...stale].join(" | ")}`,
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

import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  api,
  applyDisplay,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  signedInContext,
  setupBrowser,
  ui,
  type Display,
} from "./support/harness";
import { seedAccount, seedEntry } from "./support/seed";

setupBrowser();
it("generates a scheduled version and alerts before either area is opened", async () => {
  const { context, page } = await signedIn();
  const today = todayInBrazil();
  const account = await seedAccount(context);
  await seedEntry(context, account.id, {
    description: "Despesa sintética do worker",
    categoryId: null,
  });
  await api(context).post("/api/reports/schedules", {
    type: "summary",
    frequency: "weekly",
    nextRun: today,
  });
  expect(page.url()).toBe("about:blank");
  await expect
    .poll(
      async () => {
        const response = await context.request.get(
          `${e2e().origin}/api/reports/versions`,
        );
        return (await response.json()).versions.length;
      },
      { timeout: 45000, interval: 500 },
    )
    .toBe(1);
  await expect
    .poll(
      async () => {
        const response = await context.request.get(
          `${e2e().origin}/api/notifications`,
        );
        return (await response.json()).unread;
      },
      { timeout: 45000, interval: 500 },
    )
    .toBeGreaterThan(0);
  await page.goto(`${e2e().origin}/app/reports?tab=versions`);
  await ui(page.locator('a[href^="/app/reports/"]')).toHaveCount(1);
  await page.reload();
  const versions = await (
    await context.request.get(`${e2e().origin}/api/reports/versions`)
  ).json();
  expect(versions.versions).toHaveLength(1);
});

const displays: Display[] = [
  { locale: "pt-BR", theme: "light", width: 360 },
  { locale: "en", theme: "dark", width: 768 },
  { locale: "pt-BR", theme: "dark", width: 1440 },
];
describe("worker PDFs", () => {
  it.each(
    displays.map(
      (display) =>
        [
          `${display.locale} ${display.theme} ${display.width}px`,
          display,
        ] as const,
    ),
  )("prepares, downloads and protects a PDF (%s)", async (_, display) => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, display);
    const account = await seedAccount(context, {
      nickname:
        "Conta sintética com um nome longo para conferir o relatório e sua apresentação",
    });
    await seedEntry(context, account.id, {
      amount: "999999999.99",
      description: "Movimento sintético de valor alto",
    });
    const today = todayInBrazil();
    const { version } = await api(context).post("/api/reports/versions", {
      type: "summary",
      from: `${today.slice(0, 7)}-01`,
      to: today,
    });
    const base = `${e2e().origin}/api/reports/versions/${version.id}/pdf`;
    expect(
      (await context.request.get(`${base}?locale=${display.locale}`)).status(),
    ).toBe(409);
    await page.goto(`${e2e().origin}/app/reports/${version.id}`);
    await page
      .getByRole("button", {
        name: display.locale === "en" ? "Prepare PDF" : "Preparar PDF",
        exact: true,
      })
      .click();
    const link = page.getByRole("link", {
      name: display.locale === "en" ? "Download PDF" : "Baixar PDF",
      exact: true,
    });
    await ui(link).toBeVisible({ timeout: 45000 });
    await expectNoOverflow(page);
    await expectAccessible(page);
    await mkdir(resolve("test-results/worker"), { recursive: true });
    await page.screenshot({
      path: resolve(
        `test-results/worker/pdf-${display.locale}-${display.width}-${display.theme}.png`,
      ),
      fullPage: true,
    });
    const downloaded = page.waitForEvent("download");
    await link.click();
    const download = await downloaded;
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(download.suggestedFilename()).toContain(display.locale);
    const other = await signedInContext();
    for (const url of [
      `${base}/status?locale=${display.locale}`,
      `${base}?locale=${display.locale}`,
    ])
      expect((await other.context.request.get(url)).status()).toBe(404);
    const foreign = await other.context.request.post(base, {
      headers: { Origin: e2e().origin },
      data: { locale: display.locale },
    });
    expect(foreign.status()).toBe(404);
    const second = await context.request.post(base, {
      headers: { Origin: e2e().origin },
      data: { locale: display.locale },
    });
    expect(second.status()).toBe(200);
    expect((await second.json()).status).toBe("ready");
  });
});

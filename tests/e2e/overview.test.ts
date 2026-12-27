import { expect, it } from "vitest";
import {
  api,
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { todayInBrazil } from "@/lib/brazil-date";
import { addDays } from "@/modules/planning/domain/calendar";
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";

setupBrowser();

it("computes the overview from synced entities across areas and months, reading each collection once", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const account = await seedAccount(context, {
    nickname: "Conta visão geral sintética",
  });
  await seedBalance(context, account.id, "1500.00");
  await seedEntry(context, account.id, {
    description: "Movimento visão geral sintético",
  });
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });

  const reads = watchEntityReads(page);
  await page.goto(`${origin}/app`);
  await ui(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();

  await page.locator('aside nav a[href="/app/accounts"]').click();
  await ui(
    page.getByRole("link", {
      name: "Conta visão geral sintética",
      exact: false,
    }),
  ).toBeVisible();
  await page.locator('aside nav a[href="/app"]').click();
  await ui(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();

  await page.locator('a[href^="/app?month="]').first().click();
  await ui(page).toHaveURL(/month=/u);
  await ui(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  // Another month is computed in the tab: no projection read, each collection loaded once.
  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
});

it("changes the account filter without discarding the unfiltered overview", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const account = await seedAccount(context, {
    nickname: "Conta filtro sintética",
  });
  await seedAccount(context, { nickname: "Outra conta filtro sintética" });
  await applyDisplay(context, page, {
    locale: "en",
    theme: "light",
    width: 1440,
  });
  const reads = watchEntityReads(page);
  let documents = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.resourceType() === "document")
      documents += 1;
  });
  await page.goto(`${origin}/app`);
  const filter = page.getByRole("button", { name: /^Accounts shown/u });
  await filter.click();
  await page
    .getByRole("menu", { name: "Accounts shown" })
    .getByRole("menuitemcheckbox", {
      name: "Conta filtro sintética",
      exact: true,
    })
    .click();
  await page.keyboard.press("Escape");
  await ui(page).toHaveURL(new RegExp(`accountIds=${account.id}`, "u"));
  await page.locator('aside nav a[href="/app"]').click();
  await ui(filter).toContainText("All accounts");
  expect(documents).toBe(1);
  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
});

it("answers to the mouse and to touch on the trail with the date, the balance and what is due", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn({ hasTouch: true });
  const account = await seedAccount(context, {
    nickname: "Conta trilha sintética",
  });
  await seedBalance(context, account.id, "1500.00");
  await seedEntry(context, account.id, {
    description: "Aluguel sintético",
    amount: "400.00",
    status: "pending",
    date: addDays(todayInBrazil(), 5),
  });
  await applyDisplay(context, page, {
    locale: "pt-BR",
    theme: "light",
    width: 1440,
  });
  const chart = page.locator('[data-anchor] [data-chart-graphic="trail"]');
  const detail = chart.locator("[data-trail-detail]");
  /** Middle of the first mark of what is expected. */
  const due = async () => {
    const box = await chart
      .locator("svg circle.stroke-trail")
      .first()
      .boundingBox();
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  };
  await page.goto(`${origin}/app`);
  await ui(chart).toBeVisible();
  const mark = await due();
  await page.mouse.move(mark.x, mark.y);
  await ui(detail).toContainText("Aluguel sintético");
  await ui(detail).toContainText(/Saldo previsto\s*R\$\s1\.100,00/u);
  await ui(detail).toContainText(/\u2212R\$\s400,00/u);
  await page.mouse.move(2, 2);
  await ui(detail).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 800 });
  await chart.scrollIntoViewIfNeeded();
  const spot = await due();
  await page.touchscreen.tap(spot.x, spot.y);
  // It stays after the finger leaves, inside the screen, until a touch somewhere else.
  await ui(detail).toContainText("Aluguel sintético");
  const box = await detail.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  await page
    .getByRole("heading", { name: "Início", exact: true })
    .tap({ force: true });
  await ui(detail).toHaveCount(0);
});

it("says the essential on a phone and opens the rest in place, without leaving the button", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn({ hasTouch: true });
  const account = await seedAccount(context, {
    nickname: "Conta celular sintética",
  });
  await seedBalance(context, account.id, "1500.00");
  for (const days of [1, 2, 3, 4, 5])
    await api(context).post(
      "/api/planning/recurrences",
      {
        name: `Conta sintética ${days}`,
        kind: "expense",
        amount: "10.00",
        amountType: "fixed",
        unit: "month",
        interval: 1,
        startDate: addDays(todayInBrazil(), days),
        endDate: null,
        accountId: account.id,
        categoryId: null,
        active: true,
      },
      201,
    );
  await applyDisplay(context, page, {
    locale: "pt-BR",
    theme: "light",
    width: 390,
  });
  await page.goto(`${origin}/app`);
  const fold = page.getByRole("button", { name: /: O que vem agora$/u });
  const rows = page
    .locator("section", { has: fold })
    .locator("ol")
    .getByRole("listitem");
  await ui(rows).toHaveCount(3);
  await fold.focus();
  await page.keyboard.press("Enter");
  await ui(rows).toHaveCount(5);
  await ui(fold).toBeFocused();
  await ui(fold).toHaveAttribute("aria-expanded", "true");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  // A wider window, such as a turned tablet, has the whole page back at once.
  await page.setViewportSize({ width: 1024, height: 768 });
  await ui(fold).toHaveCount(0);
  await ui(rows).toHaveCount(0);
  await ui(page.getByRole("link", { name: "Abrir agenda" })).toBeVisible();
});

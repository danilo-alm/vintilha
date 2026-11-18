import { expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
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
    page.getByRole("heading", { name: "Overview", exact: true }),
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
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();

  await page.locator('a[href^="/app?month="]').first().click();
  await ui(page).toHaveURL(/month=/u);
  await ui(
    page.getByRole("heading", { name: "Overview", exact: true }),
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
  await ui(page.getByRole("form", { name: "Accounts analyzed" })).toBeVisible();
  const filter = page.getByRole("form", { name: "Accounts analyzed" });
  await filter.getByRole("button", { name: /Accounts analyzed:/u }).click();
  await page
    .getByRole("menu", { name: "Accounts analyzed" })
    .getByRole("menuitemcheckbox", {
      name: "Conta filtro sintética",
      exact: true,
    })
    .click();
  await page.keyboard.press("Escape");
  await filter.getByRole("button", { name: "Apply filters" }).click();
  await ui(page).toHaveURL(new RegExp(`accountIds=${account.id}`, "u"));
  await page.locator('aside nav a[href="/app"]').click();
  await ui(page.getByRole("form", { name: "Accounts analyzed" })).toBeVisible();
  expect(documents).toBe(1);
  expect(reads.projection).toEqual([]);
  const asked = reads.asked.flatMap((list) => list.split(","));
  expect(asked.length).toBe(new Set(asked).size);
});

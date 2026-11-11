import { expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";

setupBrowser();

it("reuses the private overview after visiting another area and separates month filters", async () => {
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

  let reads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/overview/page"
    )
      reads += 1;
  });

  const firstRead = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/overview/page",
  );
  await page.goto(`${origin}/app`);
  expect((await firstRead).status()).toBe(200);
  await ui(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  expect(reads).toBe(1);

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
  expect(reads).toBe(1);

  await page.locator('a[href^="/app?month="]').first().click();
  await ui(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await expect.poll(() => reads).toBe(2);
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
  let reads = 0;
  let documents = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/overview/page"
    )
      reads += 1;
    if (request.isNavigationRequest() && request.resourceType() === "document")
      documents += 1;
  });
  await page.goto(`${origin}/app`);
  await ui(page.getByRole("form", { name: "Accounts analyzed" })).toBeVisible();
  expect(reads).toBe(1);
  const filter = page.getByRole("form", { name: "Accounts analyzed" });
  await filter.getByRole("button", { name: /Accounts analyzed:/u }).click();
  await page
    .getByRole("menu", { name: "Accounts analyzed" })
    .getByRole("menuitemcheckbox", { name: "Conta filtro sintética" })
    .click();
  await page.keyboard.press("Escape");
  await filter.getByRole("button", { name: "Apply filters" }).click();
  await ui(page).toHaveURL(new RegExp(`accountIds=${account.id}`, "u"));
  await expect.poll(() => reads).toBe(2);
  await page.locator('aside nav a[href="/app"]').click();
  await ui(page.getByRole("form", { name: "Accounts analyzed" })).toBeVisible();
  expect(reads).toBe(2);
  expect(documents).toBe(1);
});

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import {
  expect,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Provider doubles stay in the browser test: no fixture route or real provider is enabled. */
export async function verifyAssistantConversation(
  page: Page,
  context: BrowserContext,
  origin: string,
) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const status = await context.request.get(`${origin}/api/external/status`);
  expect(status.status()).toBe(200);
  expect((await status.json()).ai).toBe(false);
  const blocked = await context.request.post(`${origin}/api/external/ask`, {
    headers: { origin },
    data: { question: "Pergunta inteiramente sintética" },
  });
  expect(blocked.status()).toBe(503);
  expect(await blocked.json()).toEqual({ error: "serviceUnavailable" });

  let calls = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/external/ask")) calls++;
  });
  await mkdir(resolve("test-results/assistant"), { recursive: true });
  for (const [locale, theme, width, height] of [
    ["pt-BR", "light", 360, 800],
    ["en", "dark", 1440, 900],
    ["en", "light", 768, 700],
    ["pt-BR", "dark", 320, 568],
  ] as const) {
    await context.addCookies([
      { name: "vintilha-locale", value: locale, url: origin },
    ]);
    await page.evaluate(
      (value) => localStorage.setItem("vintilha-theme", value),
      theme,
    );
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/app/assistant`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveClass(new RegExp(theme));
    const pt = locale === "pt-BR";
    const textbox = page.getByRole("textbox", {
      name: pt ? "Sua pergunta" : "Your question",
      exact: true,
    });
    const send = page.getByRole("button", {
      name: pt ? "Enviar pergunta" : "Send question",
      exact: true,
    });
    await expect(
      page
        .getByText(pt ? "Serviço indisponível" : "Service unavailable", {
          exact: false,
        })
        .first(),
    ).toBeVisible();
    await textbox.fill(
      "Rascunho sintético com nome longo " + "contexto ".repeat(40),
    );
    await textbox.press("End");
    await textbox.press("Shift+Enter");
    await textbox.press("a");
    await expect(textbox).toHaveValue(/\na$/);
    await textbox.press("Enter");
    await expect(send).toBeDisabled();
    expect(calls).toBe(0);
    await expect(textbox).toBeFocused();
    await expect(textbox).toHaveAttribute("maxlength", "1000");
    const box = await textbox.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(48);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await textbox.fill("");
    await page.screenshot({
      path: resolve(
        `test-results/assistant/empty-${locale}-${theme}-${width}.png`,
      ),
      fullPage: true,
    });
  }

  // Availability, requests and answers below are controlled synthetic doubles only.
  await context.addCookies([
    { name: "vintilha-locale", value: "en", url: origin },
  ]);
  await page.setViewportSize({ width: 1440, height: 900 });
  let statusCode = 200;
  await page.route("**/api/external/status", (route) =>
    route.fulfill({
      status: statusCode,
      json:
        statusCode === 200
          ? { ai: true, "open-finance": false, "market-data": false }
          : { error: "unavailable" },
    }),
  );
  let pending: Route | undefined;
  const questions: string[] = [];
  await page.route("**/api/external/ask", (route) => {
    const body = route.request().postDataJSON();
    expect(Object.keys(body)).toEqual(["question"]);
    questions.push(body.question);
    pending = route;
  });
  await page.goto(`${origin}/app/assistant`);
  const textbox = page.getByRole("textbox", {
    name: "Your question",
    exact: true,
  });
  const send = page.locator('form button[type="submit"]');
  const log = page.getByRole("log");
  await textbox.fill("   ");
  await expect(send).toBeDisabled();
  await textbox.fill("Synthetic question");
  await textbox.dispatchEvent("keydown", {
    key: "Enter",
    code: "Enter",
    isComposing: true,
  });
  expect(questions).toHaveLength(0);
  await textbox.press("Shift+Enter");
  await textbox.press("a");
  await textbox.press("Enter");
  await expect.poll(() => questions.length).toBe(1);
  expect(questions[0]).toBe("Synthetic question\na");
  await expect(send).toBeDisabled();
  await textbox.press("Enter");
  expect(questions).toHaveLength(1);
  await expect(log).toContainText("Synthetic question");
  await pending!.fulfill({
    json: {
      answer: {
        text: "Synthetic evidence-backed reply: R$ 9.999.999,99.",
        evidence: [
          {
            label: "Synthetic transactions",
            href: "/app/transactions?month=2026-11",
          },
        ],
        hypotheses: ["Synthetic hypothesis, not a calculated fact."],
      },
    },
  });
  await expect(log).toContainText("Synthetic evidence-backed reply");
  await expect(
    log.getByRole("link", { name: "Synthetic transactions", exact: true }),
  ).toHaveAttribute("href", "/app/transactions?month=2026-11");
  await expect(log).toContainText(
    "Synthetic hypothesis, not a calculated fact.",
  );
  await expect(textbox).toHaveValue("");
  await expect(textbox).toBeFocused();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);

  const privacy = page.getByRole("button", {
    name: "Hide amounts",
    exact: true,
  });
  await privacy.click();
  await expect(log).not.toContainText("9.999.999");
  await expect(log).not.toContainText("Synthetic question");
  await expect(log.getByRole("link")).toHaveCount(0);
  await privacy.click();
  await expect(log).toContainText("9.999.999");

  await textbox.fill("Synthetic question preserved after a failure");
  await send.click();
  await expect.poll(() => questions.length).toBe(2);
  await pending!.fulfill({ status: 500, json: { error: "unavailable" } });
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.screenshot({
    path: resolve("test-results/assistant/error-en-1440.png"),
    fullPage: true,
  });
  const retry = page.getByRole("button", { name: /try again|retry/i });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(() => questions.length).toBe(3);
  expect(questions[2]).toBe(questions[1]);
  await pending!.fulfill({
    status: 503,
    json: { error: "serviceUnavailable" },
  });
  await expect(
    page.getByText("Service unavailable", { exact: false }).first(),
  ).toBeVisible();
  await expect(send).toBeDisabled();
  await expect(log).toContainText(
    "Synthetic question preserved after a failure",
  );

  // Failure to confirm availability must also fail closed and preserve the draft.
  statusCode = 503;
  await page.reload();
  await textbox.fill("Synthetic unsent draft");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(send).toBeDisabled();
  statusCode = 200;
  await page
    .getByRole("button", { name: /try again|retry|check again/i })
    .click();
  await expect(send).toBeEnabled();
  await expect(textbox).toHaveValue("Synthetic unsent draft");
  // A malformed success payload is never presented as an answer.
  await send.click();
  await expect.poll(() => questions.length).toBe(4);
  await pending!.fulfill({
    json: { answer: { text: "Untrusted malformed reply" } },
  });
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(log).not.toContainText("Untrusted malformed reply");
  await page.reload();
  await expect(log).not.toContainText("Synthetic question");

  // Long content stresses the scroll container and mobile wrapping, including no optional sections.
  for (let i = 0; i < 5; i++) {
    await textbox.fill(
      `Synthetic long question ${i}: ${"context ".repeat(70)}`,
    );
    await send.click();
    await expect.poll(() => questions.length).toBe(5 + i);
    await pending!.fulfill({
      json: {
        answer: {
          text: `Synthetic long reply ${i}. ${"word ".repeat(160)} ${"X".repeat(160)}`,
          evidence: [],
          hypotheses: [],
        },
      },
    });
    await expect(log).toContainText(`Synthetic long reply ${i}.`);
  }
  await textbox.fill(
    "Synthetic delayed answer while reading previous messages",
  );
  await send.click();
  await expect.poll(() => questions.length).toBe(10);
  await log.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect(
    page.getByRole("button", { name: /latest messages/i }),
  ).toBeVisible();
  await pending!.fulfill({
    json: {
      answer: {
        text: "Synthetic delayed reply.",
        evidence: [],
        hypotheses: [],
      },
    },
  });
  await expect(log).toContainText("Synthetic delayed reply.");
  expect(await log.evaluate((element) => element.scrollTop)).toBe(0);
  await page.getByRole("button", { name: /latest messages/i }).click();
  expect(await log.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  for (const [width, height] of [
    [1440, 900],
    [768, 700],
    [320, 568],
    [667, 320],
  ] as const) {
    await page.setViewportSize({ width, height });
    await textbox.focus();
    await expect
      .poll(async () => {
        const box = await textbox.boundingBox();
        return box !== null && box.y + box.height <= height;
      })
      .toBe(true);
    const composer = await textbox.boundingBox();
    const messages = await log.boundingBox();
    expect(
      messages!.height,
      `Readable conversation height at ${width}x${height}`,
    ).toBeGreaterThanOrEqual(96);
    expect(messages!.y + messages!.height).toBeLessThanOrEqual(composer!.y);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: resolve(`test-results/assistant/conversation-en-${width}.png`),
      fullPage: true,
    });
  }
  const phoneContext = await context.browser()!.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await phoneContext.addCookies(await context.cookies());
  const phone = await phoneContext.newPage();
  await phone.goto(`${origin}/app/assistant`);
  const phoneTextbox = phone.getByRole("textbox", {
    name: "Your question",
    exact: true,
  });
  await phoneTextbox.tap();
  await phoneTextbox.fill("Synthetic draft on touch screen");
  await expect(
    phone.getByText("Service unavailable", { exact: false }).first(),
  ).toBeVisible();
  const phoneSend = phone.locator('form button[type="submit"]');
  await expect(phoneSend).toBeDisabled();
  const target = await phoneSend.boundingBox();
  expect(target!.width).toBeGreaterThanOrEqual(44);
  expect(target!.height).toBeGreaterThanOrEqual(44);
  await phone
    .getByRole("button", { name: "Help about Your question", exact: true })
    .tap();
  await expect(phone.getByRole("dialog")).toContainText("Shift+Enter");
  await phone.getByRole("button", { name: "Close help", exact: true }).tap();
  await expect(phoneTextbox).toHaveValue("Synthetic draft on touch screen");
  await phoneContext.close();
  expect(errors).toEqual([]);
}

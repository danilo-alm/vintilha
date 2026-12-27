import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { it } from "vitest";
import { todayInBrazil } from "@/lib/brazil-date";
import { suggestCycle } from "@/modules/cards/domain/card";
import {
  api,
  applyDisplay,
  e2e,
  setupBrowser,
  signedIn,
  ui,
} from "./support/harness";
import { seedAccount, seedBalance, seedEntry } from "./support/seed";

setupBrowser();
const english = { locale: "en", theme: "light", width: 1440 } as const;

/** 1,500.50 in the account and one open invoice of 100.00. */
async function seedOpenInvoice(context: BrowserContext) {
  const { post } = api(context);
  const today = todayInBrazil();
  const account = await seedAccount(context);
  await seedBalance(context, account.id);
  const terms = { closingDay: 28, dueDay: 5 };
  const { card } = await post(
    "/api/cards",
    {
      nickname: "Cartão sintético",
      institutionId: null,
      last4: null,
      product: "",
      ...terms,
      creditLimit: null,
      payAccountId: account.id,
      currency: "BRL",
    },
    201,
  );
  const cycle = suggestCycle(terms, today);
  await post(
    `/api/cards/${card.id}/charges`,
    {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: today,
        description: "Compra sintética",
        merchant: "Loja",
        amount: "100.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: cycle,
        categoryId: null,
        refundOf: null,
      },
    },
    201,
  );
  return { account, card: card as { id: string }, cycle, today };
}

it("shows the same net worth on the overview and on its own page with an open invoice", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await seedOpenInvoice(context);
  await applyDisplay(context, page, english);
  await page.goto(`${origin}/app`);
  await ui(page.getByText(/1,400\.50/u).first()).toBeVisible();
  await page.getByRole("link", { name: "Open net worth", exact: true }).click();
  const total = page.getByRole("region", { name: "Net worth", exact: true });
  await ui(total.getByText(/1,400\.50/u).first()).toBeVisible();
});

it("keeps an invoice payment apart from expenses and transfers", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const { account, card, cycle, today } = await seedOpenInvoice(context);
  await api(context).post(
    `/api/cards/${card.id}/payments`,
    {
      requestId: randomUUID(),
      cycle,
      accountId: account.id,
      date: today,
      amount: "100.00",
    },
    201,
  );
  await applyDisplay(context, page, english);
  await page.goto(`${origin}/app/transactions`);
  // What only passed through the accounts is told apart from the result.
  const summary = page.getByRole("region", { name: "Not in the result" });
  const paid = summary
    .locator("dl > div")
    .filter({ hasText: "Statements paid" });
  await ui(paid).toContainText("100.00");
  // Paying the card is no transfer, and what did not happen takes no line.
  await ui(summary.getByText(/Between your accounts/u)).toHaveCount(0);
  await ui(page.getByText("Statement", { exact: true })).toBeVisible();
  await paid.getByRole("link").click();
  await ui(page).toHaveURL(/metric=cardPayment/u);
  await ui(page.getByText("100.00").first()).toBeVisible();
});

it("shows an invoice once on the overview, and its closing in the same line of the agenda", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  await seedOpenInvoice(context);
  await applyDisplay(context, page, english);
  await page.goto(`${origin}/app`);
  const next = page
    .locator("main section")
    .filter({ has: page.getByRole("heading", { name: "Coming up" }) })
    .last();
  const due = next.getByRole("listitem").filter({ hasText: "100.00" });
  await ui(due).toHaveCount(1);
  await ui(page.getByText(/ closes$/u)).toHaveCount(0);
  await page.goto(`${origin}/app/planning/agenda`);
  const listed = page.getByRole("listitem").filter({ hasText: "100.00" });
  await ui(listed).toHaveCount(1);
  await ui(listed).toContainText(/closes /u);
  await ui(page.getByText(/ closes$/u)).toHaveCount(0);
});

it("starts the money without a destination from the balance and the invoice, not from what was received", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const { account, today } = await seedOpenInvoice(context);
  await seedEntry(context, account.id, {
    kind: "income",
    date: today,
    amount: "5000.00",
  });
  await seedEntry(context, account.id, {
    kind: "expense",
    date: today,
    amount: "4900.00",
  });
  const { post, patch } = api(context);
  const { envelope } = await post("/api/planning/envelopes", {
    name: "Envelope sintético",
    categoryIds: [],
  });
  await patch(`/api/planning/envelopes/${envelope.id}`, {
    action: "allocate",
    version: envelope.version,
    month: today.slice(0, 7),
    amount: "300.00",
  });
  await applyDisplay(context, page, english);
  await page.goto(`${origin}/app/planning/budgets/envelopes`);
  // 1,500.50 + 5,000 - 4,900 in the account, less the invoice of 100 and the envelope of 300.
  await ui(
    page.getByRole("region", { name: "Without a destination today" }),
  ).toContainText("1,200.50");
  await ui(
    page.locator("dl > div").filter({ hasText: "In the accounts today" }),
  ).toContainText("1,600.50");
  await ui(
    page.locator("dl > div").filter({ hasText: "Invoices to pay" }),
  ).toContainText("100.00");
  await ui(
    page.locator("dl > div").filter({ hasText: "In envelopes" }),
  ).toContainText("300.00");
});

it("records today's movement by default and lets a complete date be typed over", async () => {
  const { origin } = e2e();
  const { context, page } = await signedIn();
  const account = await seedAccount(context);
  await seedBalance(context, account.id);
  await applyDisplay(context, page, english);
  await page.goto(`${origin}/app/transactions`);
  await page
    .getByRole("button", { name: "New transaction", exact: true })
    .click();
  const [year, month, day] = todayInBrazil().split("-");
  await ui(
    page.getByRole("button", { name: "Today", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Another date", exact: true }).click();
  const date = page.getByRole("textbox", { name: "Date", exact: true });
  // Home and End do not move the caret in a text field on every system.
  const caretAt = (position: number) =>
    date.evaluate((element, at) => {
      (element as HTMLInputElement).focus();
      (element as HTMLInputElement).setSelectionRange(at, at);
    }, position);
  await ui(date).toHaveValue(`${month}/${day}/${year}`);
  await caretAt(10);
  await date.pressSequentially("01152020");
  await ui(date).toHaveValue("01/15/2020");
  await ui(page.getByText(/does not change the balance/u)).toBeVisible();
  await caretAt(0);
  await date.pressSequentially("7");
  await ui(date).toHaveValue("07/15/2020");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Save (expense|purchase|transaction)$/u })
    .click();
  await ui(page.getByText("Enter an amount greater than zero.")).toBeVisible();
  await ui(page.getByText("Write a description.")).toBeVisible();
});

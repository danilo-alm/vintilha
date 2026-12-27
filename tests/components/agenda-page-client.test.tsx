import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { AgendaPageClient } from "@/modules/planning/components/agenda-page-client";
import { EntityStore } from "@/lib/entity-store";
import { syntheticAccount, syntheticEntries } from "./entities";
import { renderUi, serveEntities, type Locale } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const cardId = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
const series = (
  digit: string,
  name: string,
  kind: string,
  amount: string,
  startDate: string,
) => ({
  id: `0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0${digit}`,
  version: 1,
  name,
  kind,
  amount,
  amountType: "fixed",
  unit: "month",
  interval: 1,
  startDate,
  endDate: null,
  accountId,
  categoryId: null,
  active: true,
  exceptions: [],
  links: [],
});
const collections = {
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "cards.cards": [
    {
      id: cardId,
      version: 1,
      nickname: "Cartão sintético",
      institutionId: null,
      last4: null,
      product: "",
      closingDay: 15,
      dueDay: 25,
      creditLimit: null,
      payAccountId: null,
      currency: "BRL",
      archived: false,
    },
  ],
  "cards.charges": [
    {
      id: "charge",
      version: 1,
      cardId,
      kind: "purchase",
      date: "2026-11-05",
      description: "Compra sintética",
      merchant: "Loja",
      amount: "42.00",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
      requestId: null,
      planGroupId: null,
    },
  ],
  "planning.recurrences": [
    series("1", "Salário sintético", "income", "5000.00", "2026-11-20"),
    series("2", "Aluguel sintético", "expense", "1500.00", "2026-12-05"),
  ],
  // Three months of the same charge: a suggestion, which now lives only in the review.
  "ledger.entries": syntheticEntries(
    ...["2026-08-05", "2026-09-05", "2026-10-06"].map((date) => ({
      accountId,
      amount: "39.90",
      date,
      description: "Assinatura sintética",
    })),
  ),
};
const show = async (
  input = {},
  options: { locale?: Locale; hidden?: boolean } = {},
) => {
  serveEntities(collections);
  renderUi(<AgendaPageClient input={input} skeleton={<p>Loading</p>} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    ...options,
  });
  await screen.findByRole("link", { name: /^(Lista|List)$/u });
};
const plain = (node: Element) => node.textContent!.replace(/\s/gu, " ");

it("writes when the invoice closes in its own line of the list", async () => {
  await show();
  expect(screen.getByText("Fatura do cartão").closest("li")).toHaveTextContent(
    "Cartão sintético · fecha em 15 de nov.",
  );
  expect(screen.queryByText("Fecha a fatura do cartão")).toBeNull();
});

it("keeps the closing on its day in the calendar", async () => {
  await show({ view: "calendar", day: "2026-11-15" });
  expect(
    screen.getAllByText("Fecha a fatura do cartão").length,
  ).toBeGreaterThan(0);
});

it("folds the months after the next income into one line with what comes in and goes out", async () => {
  await show();
  const january = screen.getByRole("heading", { name: /^Janeiro/u });
  const fold = january.closest("details")!;
  expect(fold).not.toHaveAttribute("open");
  expect(plain(january)).toMatch(/saem R\$ 1\.500,00|Saem R\$ 1\.500,00/u);
  expect(within(fold).getByText("Aluguel sintético")).not.toBeVisible();
  for (const name of [/^Novembro/u, /^Dezembro/u])
    expect(
      screen.queryByRole("heading", { name })?.closest("details") ?? null,
    ).toBeNull();
  fireEvent.click(january.closest("summary")!);
  expect(within(fold).getByText("Aluguel sintético")).toBeVisible();
  // Its dates still open what can be done with them.
  const row = within(fold).getByRole("button", { name: /Aluguel sintético/u });
  fireEvent.click(row);
  expect(row).toHaveAttribute("aria-expanded", "true");
  expect(
    within(fold).getByRole("button", { name: /Marcar como paga/u }),
  ).toBeVisible();
});

it("offers the monthly bills in one line that opens on a phone", async () => {
  await show();
  const button = screen.getByRole("button", { name: /^Todo mês/u });
  expect(plain(button)).toBe("Todo mês Despesas fixas por mês R$ 1.500,00");
  expect(button).toHaveAttribute("aria-expanded", "false");
  const list = document.getElementById(button.getAttribute("aria-controls")!)!;
  expect(list).toHaveClass("max-sm:hidden");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(list).not.toHaveClass("max-sm:hidden");
  fireEvent.click(
    within(list).getByRole("button", { name: /Aluguel sintético/u }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Aluguel sintético" }),
  ).toBeVisible();
});

it("leaves what seems to repeat to the review", async () => {
  await show();
  expect(screen.queryByText("Parece que se repete")).toBeNull();
  expect(screen.queryByText("Assinatura sintética")).toBeNull();
});

it("hides the amounts of the folded lines in privacy mode", async () => {
  await show({}, { hidden: true });
  expect(document.body.textContent).not.toMatch(/1\.500,00|5\.000,00|42,00/u);
});

it("says the same in English", async () => {
  await show({}, { locale: "en" });
  expect(screen.getByText(/· closes Nov 15$/u)).toBeVisible();
});

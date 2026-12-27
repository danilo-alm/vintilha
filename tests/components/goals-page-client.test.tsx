import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { EntityStore } from "@/lib/entity-store";
import { GoalsPageClient } from "@/modules/planning/components/goals-page-client";
import { syntheticAccount, syntheticReference } from "./entities";
import { renderUi, serveEntities } from "./render";

const reais = "0a0a0a0a-0a0a-4a0a-8a0a-000000000001";
const dollars = "0a0a0a0a-0a0a-4a0a-8a0a-000000000002";
const euros = "0a0a0a0a-0a0a-4a0a-8a0a-000000000003";
const full = "0a0a0a0a-0a0a-4a0a-8a0a-000000000004";

let count = 0;
const goal = (name: string, accountId: string, saved: string) => ({
  id: `0f0f0f0f-0f0f-4f0f-8f0f-${String(++count).padStart(12, "0")}`,
  version: 1,
  kind: "goal",
  name,
  target: "10000.00",
  deadline: "2027-11-10",
  priority: 2,
  accountId,
  categoryId: null,
  emergencyMonths: null,
  essentialCategoryIds: [],
  essentialMonthly: null,
  status: "active",
  contributions: [{ id: "c1", date: "2026-11-01", amount: saved, note: "" }],
});

const clients: QueryClient[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  clients.splice(0).forEach((client) => client.clear());
});

function open(hidden = false) {
  serveEntities({
    "accounts.accounts": [
      syntheticAccount(reais, "Conta em reais"),
      syntheticAccount(dollars, "Conta em dólares", { currency: "USD" }),
      syntheticAccount(euros, "Conta em euros", { currency: "EUR" }),
      syntheticAccount(full, "Conta toda separada"),
    ],
    "balances.references": [
      syntheticReference(reais, "5000.00"),
      syntheticReference(dollars, "1000.00"),
      syntheticReference(euros, "1000.00"),
      syntheticReference(full, "400.00"),
    ],
    // No quotation for the euro.
    "ledger.rates": [
      {
        id: "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b",
        version: 1,
        currency: "USD",
        date: "2026-01-01",
        rate: "5.00",
        source: "Fonte sintética",
      },
    ],
    "planning.goals": [
      goal("Meta um", reais, "1000.00"),
      goal("Meta dois", reais, "1500.00"),
      goal("Meta em dólares", dollars, "2000.00"),
      goal("Meta em euros", euros, "300.00"),
      goal("Meta que usa tudo", full, "400.00"),
    ],
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(queryClient);
  renderUi(<GoalsPageClient skeleton={<p>Loading</p>} />, {
    queryClient,
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden,
  });
}

it("says once per account what has no goal yet, in the currency of the goals", async () => {
  open();
  // Two goals share this account: 5000 - 1000 - 1500, said once.
  expect(
    await screen.findByRole("link", { name: /Conta em reais/u }),
  ).toHaveTextContent(
    /R\$\s2\.500,00 de R\$\s5\.000,00R\$\s2\.500,00 ainda sem meta/u,
  );
  // US$ 1,000 at 5.00 is compared in reais with what the goals hold.
  expect(
    screen.getByRole("link", { name: /Conta em dólares/u }),
  ).toHaveTextContent(
    /R\$\s2\.000,00 de R\$\s5\.000,00R\$\s3\.000,00 ainda sem meta/u,
  );
  // Without a quotation nothing is known, and an account all set aside has nothing to say.
  for (const name of [/Conta em euros/u, /Conta toda separada/u])
    expect(screen.getByRole("link", { name })).not.toHaveTextContent(
      /sem meta/u,
    );
  expect(screen.getAllByText(/ainda sem meta/u)).toHaveLength(2);
});

it("keeps the goal to what it has, its target and the amount a month", async () => {
  open();
  const row = (await screen.findByRole("heading", { name: "Meta um" })).closest(
    "li",
  )!;
  expect(row).toHaveTextContent(/R\$\s1\.000,00 de R\$\s10\.000,00/u);
  expect(row).toHaveTextContent(/R\$\s750,00 por mês/u);
  expect(row).not.toHaveTextContent(/Conta em reais|sem meta|nenhuma meta/u);
});

it("hides what has no goal yet in private mode", async () => {
  open(true);
  const link = await screen.findByRole("link", { name: /Conta em reais/u });
  expect(link).toHaveTextContent(/ainda sem meta/u);
  expect(link).not.toHaveTextContent(/\d/u);
});

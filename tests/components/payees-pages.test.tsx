import { beforeEach, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PayeeDetailClient } from "@/modules/transactions/components/payee-detail-client";
import { PayeesPageClient } from "@/modules/transactions/components/payees-page-client";
import { syntheticAccount, syntheticEntries } from "./entities";
import { navigation, renderUi, serveEntities } from "./render";

const accountId = "11111111-1111-4111-8111-111111111111";
const collections = () => ({
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "cards.cards": [
    {
      id: "card",
      version: 1,
      nickname: "Cartão sintético",
      institutionId: null,
      archived: false,
    },
  ],
  "cards.charges": [
    {
      id: "charge",
      version: 1,
      cardId: "card",
      kind: "purchase",
      date: "2026-11-01",
      description: "Bolo",
      merchant: "PADARIA DO ZE",
      amount: "20.00",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
      requestId: null,
    },
  ],
  "ledger.entries": syntheticEntries(
    {
      id: "pao",
      accountId,
      amount: "10.00",
      description: "Pão",
      payee: "Padaria do Zé",
    },
    {
      accountId,
      amount: "7.00",
      description: "Encomenda",
      payee: "Padaria do Zé",
      status: "pending",
    },
    {
      accountId,
      amount: "900.00",
      kind: "income",
      description: "Aluguel",
      payee: "Ana Sintética",
    },
  ),
});
beforeEach(() => navigation.reset());

it("lists each payee once, with its main total, and searches without accents", async () => {
  serveEntities(collections());
  renderUi(<PayeesPageClient />);
  const card = await screen.findByRole("link", { name: "Padaria do Zé" });
  expect(card).toHaveAttribute(
    "href",
    "/app/transactions/payees/view?name=Padaria+do+Z%C3%A9",
  );
  const [bakery, tenant] = screen.getAllByRole("listitem");
  expect(bakery).toHaveTextContent(/Gasto.*30,00/u);
  expect(tenant).toHaveTextContent(/Recebido.*900,00/u);
  const user = userEvent.setup();
  await user.type(
    screen.getByRole("searchbox", { name: "Buscar favorecido" }),
    "do zé",
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  await user.type(screen.getByRole("searchbox"), " outro");
  expect(screen.getByText("Nenhum favorecido com esse nome")).toBeVisible();
});

it("gathers account and card records and says what the total leaves out", async () => {
  serveEntities(collections());
  navigation.searchParams = new URLSearchParams({ name: "padaria do ze" });
  renderUi(<PayeeDetailClient />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Padaria do Zé" }),
  ).toBeVisible();
  expect(screen.getByRole("region", { name: "Gasto" })).toHaveTextContent(
    "30,00",
  );
  expect(screen.getByRole("note")).toHaveTextContent(
    "Fora da soma: 1 pendente",
  );
  expect(screen.getByRole("link", { name: "Bolo" })).toHaveAttribute(
    "href",
    "/app/cards/card/charges/charge",
  );
  expect(screen.getByRole("link", { name: "Pão" })).toHaveAttribute(
    "href",
    "/app/transactions/pao",
  );
});

it("hides values and proportions in private mode", async () => {
  serveEntities(collections());
  navigation.searchParams = new URLSearchParams({ name: "Padaria do Zé" });
  const { container } = renderUi(<PayeeDetailClient />, { hidden: true });
  await screen.findByRole("heading", { level: 1 });
  expect(container).not.toHaveTextContent(/\d,\d{2}/u);
  expect(container.querySelector("[data-part]")).toBeNull();
});

it("explains an unknown name, an empty space and a failed load", async () => {
  serveEntities(collections());
  navigation.searchParams = new URLSearchParams({ name: "Ninguém" });
  const unknown = renderUi(<PayeeDetailClient />);
  expect(await screen.findByText("Favorecido não encontrado")).toBeVisible();
  unknown.unmount();
  serveEntities({});
  const empty = renderUi(<PayeesPageClient />, { locale: "en" });
  expect(await screen.findByText("No payees yet")).toBeVisible();
  empty.unmount();
  let failing = true;
  serveEntities(collections(), () => failing);
  renderUi(<PayeesPageClient />);
  const alert = await screen.findByRole("alert");
  failing = false;
  await userEvent.click(
    within(alert).getByRole("button", { name: "Tentar novamente" }),
  );
  expect(
    await screen.findByRole("link", { name: "Padaria do Zé" }),
  ).toBeVisible();
});

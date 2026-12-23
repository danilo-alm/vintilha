import { expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EntityStore } from "@/lib/entity-store";
import type { AccountView } from "@/modules/accounts/domain/account";
import { ChargeForm } from "@/modules/cards/components/charge-form";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { syntheticEntries } from "./entities";
import {
  jsonResponse,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

const accountId = "11111111-1111-4111-8111-111111111111";
const food = "22222222-2222-4222-8222-222222222222";
const home = "33333333-3333-4333-8333-333333333333";
const account = {
  id: accountId,
  nickname: "Conta sintética",
  currency: "BRL",
  archived: false,
} as AccountView;
const labels = [
  { id: food, name: "Alimentação" },
  { id: home, name: "Casa" },
].map((label) => ({
  ...label,
  type: "category" as const,
  icon: "food" as const,
  parentId: null,
}));

/** What the tab already holds when a form opens; the forms themselves read nothing. */
async function loadedStore() {
  serveEntities({
    "ledger.entries": syntheticEntries(
      { accountId, amount: "10.00", payee: "Padaria do Zé", categoryId: food },
      { accountId, amount: "10.00", payee: "Pedreiro Paulo" },
    ),
    "cards.charges": [
      {
        id: "charge",
        version: 1,
        cardId: "card",
        kind: "purchase",
        date: "2026-11-01",
        description: "Pedido",
        merchant: "Papelaria Lua",
        amount: "20.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: "2026-11",
        categoryId: home,
        refundOf: null,
        requestId: null,
      },
    ],
  });
  const store = new EntityStore();
  await store.ensure(["ledger.entries", "ledger.rates", "cards.charges"]);
  return store;
}
const category = () => screen.getByRole("combobox", { name: "Categoria" });
const names = () =>
  within(screen.getByRole("listbox", { name: "Favorecidos já usados" }))
    .getAllByRole("option")
    .map((option) => option.textContent);

async function openEntryForm() {
  const entityStore = await loadedStore();
  const spy = stubFetch(jsonResponse({ entry: { id: "synthetic" } }, 201));
  renderUi(<EntryForm accounts={[account]} labels={labels} />, {
    entityStore,
  });
  return { spy, user: userEvent.setup() };
}
const payee = () => screen.getByRole("combobox", { name: "Favorecido" });

it("suggests names from accounts and cards, and fills the usual category by keyboard", async () => {
  const { spy, user } = await openEntryForm();
  await user.type(screen.getByRole("textbox", { name: /valor/iu }), "1000");
  await user.type(screen.getByLabelText("Descrição"), "Pão");
  await user.type(payee(), "pa");
  expect(names()).toEqual(["Padaria do Zé", "Papelaria Lua", "Pedreiro Paulo"]);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(payee()).toHaveValue("Padaria do Zé");
  expect(payee()).toHaveFocus();
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(category()).toHaveTextContent("Alimentação");
  expect(
    screen.getByText("Categoria usada da última vez com este favorecido."),
  ).toBeVisible();
  // Choosing does not send the form.
  expect(spy).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /salvar/iu }));
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(sentBody(spy).details).toMatchObject({
    payee: "Padaria do Zé",
    categoryId: food,
  });
});

it("replaces only the category that came with a name, never one the person chose", async () => {
  const { user } = await openEntryForm();
  await user.type(payee(), "padaria");
  await user.click(screen.getByRole("option", { name: "Padaria do Zé" }));
  await user.clear(payee());
  await user.type(payee(), "papel");
  await user.click(screen.getByRole("option", { name: "Papelaria Lua" }));
  expect(category()).toHaveTextContent("Casa");
  await user.clear(payee());
  await user.type(payee(), "pedreiro");
  await user.click(screen.getByRole("option", { name: "Pedreiro Paulo" }));
  expect(category()).toHaveTextContent("Sem categoria");

  await user.click(category());
  await user.click(screen.getByRole("option", { name: "Casa" }));
  await user.clear(payee());
  await user.type(payee(), "padaria");
  await user.click(screen.getByRole("option", { name: "Padaria do Zé" }));
  expect(category()).toHaveTextContent("Casa");
});

it("stays a free field: a new name is kept, and Escape closes only the list", async () => {
  const { user } = await openEntryForm();
  await user.type(payee(), "pad");
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).toBeNull();
  await user.type(payee(), "eiro novo");
  expect(payee()).toHaveValue("padeiro novo");
  expect(screen.queryByRole("listbox")).toBeNull();
  await user.tab();
  expect(payee()).toHaveValue("padeiro novo");
});

it("suggests the same names in a card purchase", async () => {
  const entityStore = await loadedStore();
  const spy = stubFetch(jsonResponse({ charge: { id: "new" } }, 201));
  renderUi(
    <ChargeForm
      card={{ id: "card", closingDay: 10, dueDay: 17 }}
      categories={labels}
      purchases={[]}
      today="2026-11-10"
    />,
    { entityStore },
  );
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Descrição"), "Pão");
  await user.type(screen.getByLabelText(/valor/iu), "1000");
  await user.type(
    screen.getByRole("combobox", { name: "Estabelecimento" }),
    "padaria",
  );
  await user.click(screen.getByRole("option", { name: "Padaria do Zé" }));
  expect(
    screen.getByRole("combobox", { name: "Categoria (opcional)" }),
  ).toHaveTextContent("Alimentação");
  await user.click(screen.getByRole("button", { name: "Salvar lançamento" }));
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(sentBody(spy).details).toMatchObject({
    merchant: "Padaria do Zé",
    categoryId: food,
  });
});

import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialogContext } from "@/components/ui/form-dialog-context";
import { EntityStore } from "@/lib/entity-store";
import type { AccountView } from "@/modules/accounts/domain/account";
import { ChargeForm } from "@/modules/cards/components/charge-form";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { syntheticEntries } from "./entities";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

const brl = {
  id: "11111111-1111-4111-8111-111111111111",
  nickname: "Conta Real",
  currency: "BRL",
  archived: false,
  version: 1,
} as unknown as AccountView;
const usd = {
  ...brl,
  id: "22222222-2222-4222-8222-222222222222",
  nickname: "Conta Dólar",
  currency: "USD",
} as AccountView;
const food = "33333333-3333-4333-8333-333333333333";
const trip = "44444444-4444-4444-8444-444444444444";
const labels = [
  { id: food, name: "Alimentação", type: "category" as const },
  { id: trip, name: "Viagem", type: "tag" as const },
].map((label) => ({ ...label, icon: "food" as const, parentId: null }));
const card = {
  id: "55555555-5555-4555-8555-555555555555",
  version: 1,
  nickname: "Cartão Azul",
  institutionId: null,
  last4: null,
  product: "",
  closingDay: 10,
  dueDay: 17,
  creditLimit: null,
  payAccountId: null,
  currency: "BRL",
  archived: false,
};

type User = ReturnType<typeof userEvent.setup>;
type Entities = Parameters<typeof serveEntities>[0];
/** What the tab already holds when the form opens; the form itself reads nothing. */
async function storeOf(entities: Entities) {
  serveEntities(entities);
  const store = new EntityStore();
  await store.ensure(Object.keys(entities) as never);
  return store;
}
const line = (name: string) => screen.getByRole("combobox", { name });
/** The likely answers of a question, at one tap; the menu with all of them is among them. */
const pills = (name: string) => screen.queryByRole("group", { name });
/** What a question has as its answer, on a pill or on the line of its menu. */
const answer = (name: string) => {
  const group = pills(name);
  return group
    ? within(group).getByRole("button", { pressed: true })
    : line(name);
};
async function choose(user: User, name: string, option: string | RegExp) {
  const group = pills(name);
  const pill = group && within(group).queryByRole("button", { name: option });
  if (pill) return user.click(pill);
  await user.click(line(name));
  await user.click(await screen.findByRole("option", { name: option }));
}
const amount = () =>
  screen.getByRole("textbox", { name: /^valor( da parcela)?\s*(\(USD\))?$/iu });
const description = () => screen.getByLabelText("Descrição");
const submit = (user: User) =>
  user.click(screen.getByRole("button", { name: /^Salvar/u }));
const setup = (props: Partial<ComponentProps<typeof EntryForm>> = {}) => {
  renderUi(<EntryForm accounts={[brl, usd]} labels={[]} {...props} />);
  return userEvent.setup({ delay: null });
};
async function fill(user: User) {
  await user.type(amount(), "123,45");
  await user.type(description(), "Mercado Sintético");
}

describe("EntryForm", () => {
  it("asks how much, what and where, and nothing else", () => {
    setup();
    expect(screen.getByRole("radio", { name: "Gastei" })).toBeChecked();
    expect(screen.getAllByRole("textbox")).toEqual([amount()]);
    expect(answer("Saiu de")).toHaveTextContent("Conta Real");
    expect(answer("Quando")).toHaveTextContent("Hoje");
    for (const name of ["Notas", "Favorecido", "Status"])
      expect(screen.queryByLabelText(name)).toBeNull();
  });
  it("asks for both ends only in a transfer, and names it by itself", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ accounts: [brl, { ...usd, currency: "BRL" }] });
    await user.click(screen.getByRole("radio", { name: "Transferi" }));
    expect(amount()).toHaveFocus();
    expect(answer("De")).toHaveTextContent("Conta Real");
    expect(answer("Para")).toHaveTextContent("Conta Dólar");
    expect(screen.queryByRole("combobox", { name: "Categoria" })).toBeNull();
    await user.keyboard("50");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    const { details } = sentBody(spy);
    expect(details).toMatchObject({
      kind: "transfer",
      accountId: brl.id,
      destinationAccountId: usd.id,
      description: "Transferência para Conta Dólar",
    });
    expect(details.destinationDate).toBe(details.date);
  });
  it("swaps the accounts when the same one is chosen for the other end", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "Transferi" }));
    await choose(user, "De", "Conta Dólar");
    expect(answer("Para")).toHaveTextContent("Conta Real");
  });
  it("asks for what arrived in another currency and on another day", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "Transferi" }));
    await user.type(amount(), "50");
    await submit(user);
    expect(
      screen.getByText("Informe o valor que chegou na conta de destino."),
    ).toBeVisible();
    await user.type(
      screen.getByRole("textbox", { name: /^Valor recebido\s*\(USD\)$/u }),
      "9",
    );
    await choose(user, "Mais", "Chegou em outro dia");
    const arrival = screen.getByRole("textbox", { name: "Chegou em" });
    await waitFor(() => expect(arrival).toHaveFocus());
    await user.clear(arrival);
    await submit(user);
    expect(spy).not.toHaveBeenCalled();
    await user.type(arrival, "31122099");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({
      destinationAmount: "9.00",
      destinationCurrency: "USD",
      destinationDate: "2099-12-31",
    });
  });
  it("records an adjustment and a reimbursement with their direction", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "Outro" }));
    expect(line("Tipo")).toHaveTextContent("Ajuste");
    screen.getByRole("radio", { name: "Outro" }).focus();
    await user.keyboard("{ArrowLeft}{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Outro" })).toHaveFocus();
    await choose(user, "Tipo", "Reembolso");
    await choose(user, "Sentido", "Saída");
    await fill(user);
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({
      kind: "reimbursement",
      direction: "out",
      categoryId: null,
    });
  });
  it("does not send an incomplete movement, marks the fields and clears them as they are answered", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await submit(user);
    expect(screen.getByText("Informe um valor maior que zero.")).toBeVisible();
    expect(screen.getByText("Escreva uma descrição.")).toBeVisible();
    await waitFor(() => expect(amount()).toHaveFocus());
    await user.type(amount(), "1");
    expect(screen.queryByText("Informe um valor maior que zero.")).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
  it("goes from the amount to the description with Enter, and saves from there", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup();
    await user.type(amount(), "10{Enter}");
    expect(description()).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    await user.keyboard("Pão{Enter}");
    await waitFor(() => expect(spy).toHaveBeenCalled());
  });
  it("dates by today in Brazil, and offers yesterday or any other day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-11T01:00:00Z"));
    try {
      const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
      const user = setup();
      await fill(user);
      await choose(user, "Quando", "Ontem");
      expect(answer("Quando")).toHaveTextContent("Ontem");
      await submit(user);
      await waitFor(() => expect(spy).toHaveBeenCalled());
      expect(sentBody(spy).details.date).toBe("2026-11-09");
      await choose(user, "Quando", "Outra data");
      const typed = screen.getByRole("textbox", { name: "Data" });
      await waitFor(() => expect(typed).toHaveFocus());
      expect(typed).toHaveValue("09/11/2026");
    } finally {
      vi.useRealTimers();
    }
  });
  it("warns that a movement before the opening balance stays out of the balance", async () => {
    const entityStore = await storeOf({
      "balances.references": [
        {
          id: brl.id,
          version: 1,
          date: "2026-10-15",
          amount: "100.00",
          note: "",
          recordedAt: "2026-10-15T12:00:00Z",
          history: [],
        },
      ],
    });
    renderUi(<EntryForm accounts={[brl]} labels={[]} />, { entityStore });
    const user = userEvent.setup({ delay: null });
    const warning = /não muda o saldo/u;
    await choose(user, "Quando", "Outra data");
    const date = screen.getByRole("textbox", { name: "Data" });
    fireEvent.change(date, { target: { value: "15/10/2026" } });
    expect(screen.queryByText(warning)).toBeNull();
    fireEvent.change(date, { target: { value: "14/10/2026" } });
    expect(screen.getByText(warning)).toHaveTextContent(
      "Antes do saldo inicial de Conta Real, de 15 de out. de 2026",
    );
  });
  it("sends an exact amount, taking the currency from the account", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ fixedAccountId: usd.id });
    expect(screen.queryByRole("combobox", { name: "Saiu de" })).toBeNull();
    await fill(user);
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    const { requestId, details } = sentBody(spy);
    expect(requestId).toBeTruthy();
    expect(details).toMatchObject({
      kind: "expense",
      amount: "123.45",
      currency: "USD",
      accountId: usd.id,
      description: "Mercado Sintético",
      destinationAccountId: null,
      status: "posted",
      splits: null,
    });
  });
  it("keeps the focus in the opened field when the menu gives it back after typing started", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "Transferi" }));
    await choose(user, "Mais", "Chegou em outro dia");
    const arrival = screen.getByRole("textbox", { name: "Chegou em" });
    await waitFor(() => expect(arrival).toHaveFocus());
    await user.clear(arrival);
    await user.keyboard("31");
    act(() => screen.getByRole("combobox", { name: "Mais" }).focus());
    expect(arrival).toHaveFocus();
    await user.keyboard("122099");
    expect(arrival).toHaveValue("31/12/2099");
    // Leaving on purpose still works.
    await user.tab();
    expect(arrival).not.toHaveFocus();
  });

  it("keeps every detail within reach", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ labels });
    await fill(user);
    await user.click(
      screen.getByRole("button", { name: "Favorecido, tags e nota" }),
    );
    await waitFor(() => expect(line("Favorecido")).toHaveFocus());
    await user.type(screen.getByLabelText("Notas"), "Com recibo");
    await user.click(screen.getByRole("checkbox", { name: "Viagem" }));
    await choose(user, "Mais", "Pendente");
    expect(line("Status")).toHaveTextContent("Pendente");
    await user.type(line("Favorecido"), "Ana");
    await choose(user, "Dividir", "Entre categorias");
    const parts = screen.getByRole("group", {
      name: "Divisão entre categorias",
    });
    await user.type(within(parts).getByLabelText("Valor da parte 1"), "100");
    await submit(user);
    expect(within(parts).getByRole("alert")).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
    await user.click(within(parts).getByRole("button", { name: "Completar" }));
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({
      notes: "Com recibo",
      tagIds: [trip],
      status: "pending",
      payee: "Ana",
      categoryId: null,
      splits: [
        { amount: "100.00", categoryId: null },
        { amount: "23.45", categoryId: null },
      ],
    });
    // Everything is on the screen: nothing left to offer.
    expect(screen.queryByRole("combobox", { name: "Mais" })).toBeNull();
  }, 20_000);
  it("goes on to who shares the expense when it is split with someone", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ labels });
    await fill(user);
    await choose(user, "Dividir", "Com alguém");
    expect(
      screen.getByText("Ao salvar, você diz com quem divide."),
    ).toBeVisible();
    // Changing one's mind brings the choice back.
    await user.click(screen.getByRole("button", { name: "Não dividir" }));
    expect(screen.getByRole("button", { name: "Salvar gasto" })).toBeVisible();
    await choose(user, "Dividir", "Com alguém");
    await user.click(screen.getByRole("button", { name: "Salvar e dividir" }));
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/app/sharing?split=e1",
      ),
    );
    expect(sentBody(spy).details).toMatchObject({
      amount: "123.45",
      splits: null,
    });
  });
  it("splits only an expense in reais with someone", async () => {
    const user = setup({ labels });
    await user.click(screen.getByRole("radio", { name: "Recebi" }));
    await user.click(line("Dividir"));
    expect(
      await screen.findByRole("option", { name: "Entre categorias" }),
    ).toBeVisible();
    expect(screen.queryByRole("option", { name: "Com alguém" })).toBeNull();
  });
  it("goes to the movement afterwards, keeping the list's filters", async () => {
    stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ returnQuery: "from=2026-10-01" });
    await fill(user);
    await submit(user);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/app/transactions/e1?from=2026-10-01",
      ),
    );
  });
  it("keeps the same request id when retrying, so nothing is recorded twice", async () => {
    const spy = stubFetch(
      jsonResponse({}, 503),
      jsonResponse({ entry: { id: "e1" } }, 201),
    );
    const user = setup();
    await fill(user);
    await submit(user);
    await screen.findByRole("alert");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1).requestId).toBe(sentBody(spy, 0).requestId);
  });
  it("continues what was closed before the end, under the same request id, until it is saved", async () => {
    const entityStore = new EntityStore();
    const spy = stubFetch(
      jsonResponse({}, 503),
      jsonResponse({ entry: { id: "e1" } }, 201),
    );
    const open = () =>
      renderUi(<EntryForm accounts={[brl]} labels={[]} />, { entityStore });
    const user = userEvent.setup({ delay: null });
    let view = open();
    await fill(user);
    await submit(user);
    await screen.findByRole("alert");
    view.unmount();
    view = open();
    expect(description()).toHaveValue("Mercado Sintético");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1).requestId).toBe(sentBody(spy, 0).requestId);
    await waitFor(() => expect(navigation.router.push).toHaveBeenCalled());
    view.unmount();
    view = open();
    expect(description()).toHaveValue("");
    await user.type(description(), "Outro");
    view.unmount();
    open();
    await user.click(screen.getByRole("button", { name: "Recomeçar" }));
    expect(description()).toHaveValue("");
  });

  describe("with cards", () => {
    it("records a purchase on the card, in installments, from the same question", async () => {
      const entityStore = await storeOf({ "cards.cards": [card] });
      const spy = stubFetch(jsonResponse({ charge: { id: "c1" } }, 201));
      const complete = vi.fn();
      renderUi(
        <FormDialogContext
          value={{
            container: null,
            pending: false,
            preserveRoute: true,
            close: vi.fn(),
            setPending: vi.fn(),
            complete,
          }}
        >
          <EntryForm accounts={[brl]} labels={labels} />
        </FormDialogContext>,
        { entityStore },
      );
      const user = userEvent.setup({ delay: null });
      expect(screen.queryByRole("combobox", { name: "Parcelas" })).toBeNull();
      await user.type(amount(), "100");
      await user.type(description(), "Tênis");
      await choose(user, "Saiu de", /Cartão Azul/u);
      await choose(user, "Parcelas", "3x");
      await waitFor(() => expect(line("Parcelas")).toHaveFocus());
      expect(line("Parcelas")).toHaveTextContent(
        /1x R\$\s33,34\+ 2x R\$\s33,33/u,
      );
      await submit(user);
      await waitFor(() => expect(spy).toHaveBeenCalled());
      expect(spy.mock.calls[0]![0]).toBe(`/api/cards/${card.id}/charges`);
      expect(sentBody(spy)).toMatchObject({
        requestId: expect.any(String),
        details: {
          kind: "purchase",
          amount: "100.00",
          installments: 3,
          installmentNumber: null,
          description: "Tênis",
        },
      });
      expect(complete).toHaveBeenCalledWith(
        "Registrado. As faturas foram recalculadas.",
      );
    });
    it("offers no card for money received, nor for a recorded movement", async () => {
      const entityStore = await storeOf({ "cards.cards": [card] });
      renderUi(<EntryForm accounts={[brl]} labels={[]} />, { entityStore });
      const user = userEvent.setup({ delay: null });
      await user.click(screen.getByRole("radio", { name: "Recebi" }));
      // The pills have them all, so there is no menu of others.
      expect(
        within(pills("Entrou em")!)
          .getAllByRole("button")
          .map((item) => item.textContent),
      ).toEqual(["Conta Real"]);
    });
    it("starts on the place used most of late", async () => {
      const entityStore = await storeOf({
        "ledger.entries": syntheticEntries(
          { accountId: usd.id, amount: "1.00" },
          { accountId: usd.id, amount: "1.00" },
          { accountId: brl.id, amount: "1.00" },
        ),
      });
      renderUi(<EntryForm accounts={[brl, usd]} labels={[]} />, {
        entityStore,
      });
      expect(answer("Saiu de")).toHaveTextContent("Conta Dólar");
    });
  });

  describe("editing", () => {
    const entry = {
      id: "e1",
      version: 7,
      kind: "expense",
      amount: "50.00",
      currency: "BRL",
      accountId: brl.id,
      destinationAccountId: null,
      date: "2026-10-01",
      destinationDate: null,
      description: "Existente",
      payee: "Loja",
      notes: "Guardada",
      categoryId: null,
      tagIds: [],
      status: "posted",
      direction: null,
      splits: null,
    };
    it("sends the version it read and shows what was recorded", async () => {
      const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }));
      const user = setup({ entry: entry as never });
      expect(line("Favorecido")).toHaveValue("Loja");
      expect(screen.getByLabelText("Notas")).toHaveValue("Guardada");
      expect(line("Data")).toHaveTextContent("1 de out. de 2026");
      await submit(user);
      await waitFor(() => expect(spy).toHaveBeenCalled());
      expect(spy.mock.calls[0]![0]).toBe("/api/ledger/entries/e1");
      expect(sentBody(spy)).toMatchObject({
        version: 7,
        details: { payee: "Loja", notes: "Guardada", date: "2026-10-01" },
      });
    });
    it("cannot change the nature of a recorded movement", () => {
      setup({ entry: entry as never });
      expect(screen.getByText("Despesa")).toBeVisible();
      expect(screen.queryByRole("radio")).toBeNull();
      expect(screen.queryByRole("combobox", { name: "Tipo" })).toBeNull();
    });
    it("asks before changing a conciliated movement", async () => {
      const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }));
      const user = setup({
        entry: { ...entry, reconciliationId: "r1" } as never,
      });
      await submit(user);
      await waitFor(() =>
        expect(document.querySelector("dialog")).toBeInTheDocument(),
      );
      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe("ChargeForm", () => {
  const purchaseId = "66666666-6666-4666-8666-666666666666";
  const charge = {
    id: purchaseId,
    version: 4,
    cardId: card.id,
    kind: "purchase" as const,
    date: "2026-10-01",
    description: "Sofá",
    merchant: "Loja",
    amount: "300.00",
    installments: 3,
    installmentNumber: null,
    firstCycle: "2026-10",
    categoryId: null,
    refundOf: null,
  };
  const open = (props: Partial<ComponentProps<typeof ChargeForm>> = {}) => {
    const spy = stubFetch(jsonResponse({ charge: { id: "c1" } }, 201));
    renderUi(
      <ChargeForm
        card={card}
        categories={[{ id: food, name: "Alimentação" }]}
        purchases={[]}
        today="2026-11-11"
        {...props}
      />,
    );
    return { spy, user: userEvent.setup({ delay: null }) };
  };
  it("starts over after recording outside a dialog", async () => {
    const { spy, user } = open();
    expect(line("Fatura")).toHaveTextContent("dez., vence 17 de dez.");
    await user.type(amount(), "10");
    await user.type(description(), "Pão");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({ firstCycle: "2026-12" });
    await waitFor(() => expect(description()).toHaveValue(""));
  });
  // Long menus, opened four times.
  it("records one installment alone, on the chosen statement", async () => {
    const { spy, user } = open();
    await user.type(amount(), "10");
    await user.type(description(), "Geladeira");
    await choose(user, "Parcelas", "10x");
    await choose(user, "Mais", "Só uma parcela");
    await choose(user, "Registrar", "Só a 4ª parcela");
    expect(
      screen.getByRole("textbox", { name: "Valor da parcela" }),
    ).toBeVisible();
    await choose(user, "Fatura", "janeiro de 2027");
    // Fewer installments than the chosen one bring it down with them.
    await choose(user, "Parcelas", "2x");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({
      installments: 2,
      installmentNumber: 2,
      firstCycle: "2027-01",
    });
  }, 20_000);
  it("refunds a purchase within what is left of it", async () => {
    const { spy, user } = open({
      purchases: [{ id: purchaseId, label: "Sofá", available: "10.00" }],
    });
    await user.click(screen.getByRole("radio", { name: "Estorno" }));
    expect(screen.queryByRole("combobox", { name: "Categoria" })).toBeNull();
    await user.type(description(), "Devolução");
    await user.type(amount(), "10,01");
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent(/R\$\s10,00/u);
    expect(spy).not.toHaveBeenCalled();
    await user.clear(amount());
    await user.type(amount(), "10");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({
      kind: "refund",
      refundOf: purchaseId,
      installments: 1,
      categoryId: null,
    });
  });
  it("finds the refunded purchase by typing, and never guesses among several", async () => {
    const other = "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0f";
    const { spy, user } = open({
      purchases: [
        { id: purchaseId, label: "Sofá · 1 de nov.", available: "10.00" },
        { id: other, label: "Mesa · 2 de nov.", available: "20.00" },
      ],
    });
    await user.click(screen.getByRole("radio", { name: "Estorno" }));
    await user.type(amount(), "10");
    await user.type(description(), "Devolução");
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Escolha a compra estornada.",
    );
    const search = screen.getByRole("combobox", { name: "Compra estornada" });
    await user.type(search, "nada");
    expect(screen.getByText("Nenhuma compra encontrada.")).toBeVisible();
    await user.clear(search);
    await user.type(search, "mesa");
    await user.click(screen.getByRole("option", { name: /Mesa/u }));
    expect(search).toHaveValue("Mesa · 2 de nov.");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details).toMatchObject({ refundOf: other });
  });
  it("records what the issuer charges", async () => {
    const { spy, user } = open();
    await user.click(screen.getByRole("radio", { name: "Outro" }));
    await choose(user, "Tipo", "Juros");
    expect(screen.queryByRole("combobox", { name: "Parcelas" })).toBeNull();
    await user.type(amount(), "1");
    await user.type(description(), "Juros do mês");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy).details.kind).toBe("interest");
  });
  it("corrects a purchase with its version, never below what was refunded", async () => {
    const { spy, user } = open({ charge, refunded: "100.00" });
    expect(screen.queryByRole("combobox", { name: "Tipo" })).toBeNull();
    expect(screen.getByText(/Já estornado/u)).toHaveTextContent("100,00");
    await user.clear(amount());
    await user.type(amount(), "99,99");
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /abaixo do que já foi estornado/u,
    );
    await user.clear(amount());
    await user.type(amount(), "999,99");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe(
      `/api/cards/${card.id}/charges/${purchaseId}`,
    );
    expect(sentBody(spy)).toMatchObject({
      version: 4,
      details: { amount: "999.99", installments: 3, firstCycle: "2026-10" },
    });
  });
  it("hides the amount of each installment in private mode", () => {
    renderUi(
      <ChargeForm
        card={card}
        categories={[]}
        purchases={[]}
        today="2026-11-11"
        charge={charge}
      />,
      { hidden: true },
    );
    expect(line("Parcelas")).not.toHaveTextContent("100");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import { EntityStore } from "@/lib/entity-store";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { CardForm } from "@/modules/cards/components/card-form";
import type { Card } from "@/modules/cards/domain/card";
import { NetWorthItemForm } from "@/modules/investments/components/net-worth-form";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

const today = "2026-12-23";
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const heading = (name: string) => screen.findByRole("heading", { name });
/** What the header says comes from the dialog, which jsdom opens without a top layer. */
const inDialog = (children: React.ReactNode) => (
  <FormDialog title="Cadastro" triggerLabel="Abrir">
    {children}
  </FormDialog>
);
/** The entries a flow leaves in the history, read the way the browser stores them. */
const entries = () =>
  (window.history.state as { flowStep?: { step: number } } | null)?.flowStep
    ?.step ?? 0;

afterEach(async () => {
  cleanup();
  await waitFor(() => expect(entries()).toBe(0));
});

describe("a card, from its bank", () => {
  const field = (name: string) => screen.getByLabelText(name, { exact: true });
  const days = async (
    user: ReturnType<typeof userEvent.setup>,
    closing = "28",
    due = "5",
  ) => {
    await user.click(button("Nubank"));
    await user.type(field("Fecha no dia"), closing);
    await user.type(field("Vence no dia"), due);
  };
  it("asks the bank and then the bill in one screen", async () => {
    const spy = stubFetch(jsonResponse({ card: { id: "card-1" } }, 201));
    renderUi(
      inDialog(
        <CardForm
          today={today}
          accounts={[
            {
              id: "0b7d5a1e-6f1c-4a53-9a55-0d6c2f1f0a11",
              nickname: "Corrente",
              institutionId: null,
              type: "checking",
            },
          ]}
        />,
      ),
    );
    const user = userEvent.setup({ delay: null });
    await user.click(button("Abrir"));
    expect(screen.getByText("Passo 1 de 2")).toBeVisible();
    await days(user);
    expect(screen.getByText("Passo 2 de 2")).toBeVisible();
    // A purchase made today, on the 23rd, closes this month and is due in the next one.
    expect(
      screen.getByText("Compras até 28 de dez. vencem em 5 de jan."),
    ).toBeVisible();
    await user.type(field("Limite"), "8000");
    await user.click(button("Criar cartão"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/cards");
    expect(sentBody(spy)).toEqual({
      nickname: "Cartão Nubank",
      institutionId: "nubank",
      last4: null,
      product: "",
      closingDay: 28,
      dueDay: 5,
      creditLimit: "8000.00",
      payAccountId: null,
      currency: "BRL",
      brand: null,
      openInvoice: null,
    });
    await waitFor(() => expect(entries()).toBe(0));
  });
  it("starts with what the current statement already has", async () => {
    const spy = stubFetch(jsonResponse({ card: { id: "card-1" } }, 201));
    renderUi(<CardForm today={today} accounts={[]} />);
    const user = userEvent.setup({ delay: null });
    await days(user);
    await user.type(field("A fatura atual já tem"), "900");
    await user.click(button("Criar cartão"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      openInvoice: {
        amount: "900.00",
        description: "Compras anteriores da fatura",
      },
    });
  });
  it("reaches the new card even when only the answer was lost, and the browser is stuck", async () => {
    const spy = vi.fn(async (_: RequestInfo | URL, init?: RequestInit) => {
      if (spy.mock.calls.length === 1) throw new Error("offline");
      const id = (init!.headers as Record<string, string>)["X-Entity-Ids"];
      return jsonResponse({ error: "conflict", current: { id } }, 409);
    });
    vi.stubGlobal("fetch", spy);
    renderUi(
      <FormDialog title="Cadastro" triggerLabel="Abrir" defaultOpen>
        <CardForm accounts={[]} today={today} />
      </FormDialog>,
    );
    const user = userEvent.setup({ delay: null });
    await days(user);
    await user.click(button("Criar cartão"));
    await screen.findByRole("alert");
    const go = vi
      .spyOn(window.history, "go")
      .mockImplementation(() => undefined);
    await user.click(button("Criar cartão"));
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        expect.stringMatching(/^\/app\/cards\/[0-9a-f-]{36}$/u),
      ),
    );
    go.mockRestore();
    window.history.go(-entries());
  });
  it("refuses each wrong datum next to it, before the server does", async () => {
    const spy = stubFetch(jsonResponse({}));
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await days(user, "38");
    await user.type(field("Limite"), "0");
    await user.type(field("Final"), "123");
    expect(screen.queryByText(/^Compras até/u)).toBeNull();
    await user.click(button("Criar cartão"));
    expect(field("Fecha no dia")).toBeInvalid();
    await waitFor(() => expect(field("Fecha no dia")).toHaveFocus());
    expect(screen.getByText("Use um dia de 1 a 31")).toBeVisible();
    expect(field("Vence no dia")).toBeValid();
    expect(field("Limite")).toBeInvalid();
    expect(field("Final")).toBeInvalid();
    expect(spy).not.toHaveBeenCalled();
  });
  it("keeps a name of its own when the bank changes", async () => {
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    expect(field("Nome do cartão")).toHaveValue("Cartão Nubank");
    await user.click(button("Voltar"));
    await user.click(button("Caixa"));
    expect(field("Nome do cartão")).toHaveValue("Cartão Caixa");
    await user.clear(field("Nome do cartão"));
    await user.type(field("Nome do cartão"), "Viagens");
    await user.click(button("Voltar"));
    await user.click(button("Nubank"));
    expect(field("Nome do cartão")).toHaveValue("Viagens");
  });
  it("asks in English with the same meaning", async () => {
    renderUi(<CardForm accounts={[]} today={today} />, { locale: "en" });
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    await user.type(field("Closes on day"), "28");
    await user.type(field("Due on day"), "5");
    expect(
      screen.getByText("Purchases until Dec 28 are due on Jan 5"),
    ).toBeVisible();
  });
});

describe("going back and closing", () => {
  const open = async (store = new EntityStore()) => {
    renderUi(inDialog(<CardForm accounts={[]} today={today} />), {
      entityStore: store,
    });
    const user = userEvent.setup({ delay: null });
    await user.click(button("Abrir"));
    return { user, store };
  };
  it("undoes one step with the back of the device and closes on the first", async () => {
    const { user } = await open();
    await waitFor(() => expect(entries()).toBe(1));
    await user.click(button("Nubank"));
    await waitFor(() => expect(entries()).toBe(2));
    window.history.back();
    await heading("De que banco é o cartão?");
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(entries()).toBe(0);
  });
  it("goes back from the header and leaves no entry behind when it closes", async () => {
    const { user } = await open();
    await user.click(button("Nubank"));
    await user.click(button("Voltar"));
    await heading("De que banco é o cartão?");
    await waitFor(() => expect(entries()).toBe(1));
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(entries()).toBe(0));
  });
  it("reads a cancel without the Escape key as the back gesture of Android", async () => {
    const { user } = await open();
    await user.click(button("Nubank"));
    const dialog = screen.getByRole("dialog");
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await heading("De que banco é o cartão?");
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("keeps what was answered for the same person only, and can start over", async () => {
    const { user, store } = await open();
    await user.click(button("Nubank"));
    await user.type(screen.getByLabelText("Fecha no dia"), "28");
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button("Abrir"));
    expect(await screen.findByLabelText("Fecha no dia")).toHaveValue("28");
    expect(screen.getByText("Seus dados continuam aqui.")).toBeVisible();
    await user.click(button("Recomeçar"));
    await heading("De que banco é o cartão?");
    await user.click(button("Bradesco"));
    cleanup();
    await waitFor(() => expect(entries()).toBe(0));
    // Another person signs in: another store, and nothing of the first one.
    await open(new EntityStore());
    await heading("De que banco é o cartão?");
    expect(screen.queryByText("Seus dados continuam aqui.")).toBeNull();
    cleanup();
    await waitFor(() => expect(entries()).toBe(0));
    await open(store);
    expect(await screen.findByLabelText("Nome do cartão")).toHaveValue(
      "Cartão Bradesco",
    );
  });
  it("sends the same key after closing on a failure, so nothing is created twice", async () => {
    const spy = stubFetch(
      new Error("offline"),
      jsonResponse({ account: { id: "a" } }, 201),
    );
    renderUi(inDialog(<AccountForm basePath="/app" apiPath="/api" />));
    const user = userEvent.setup({ delay: null });
    await user.click(button("Abrir"));
    await user.click(button("Nubank"));
    expect(screen.getByText("Passo 2 de 3")).toBeVisible();
    await user.click(button("Conta corrente"));
    await user.click(button("Criar conta"));
    await screen.findByRole("alert");
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button("Abrir"));
    await user.click(button("Criar conta"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    const key = (call: number) =>
      (spy.mock.calls[call]![1]!.headers as Record<string, string>)[
        "Idempotency-Key"
      ];
    expect(key(1)).toBe(key(0));
  });
});

describe("changing a card", () => {
  const card = {
    id: "card-1",
    version: 2,
    archived: false,
    nickname: "Cartão sintético",
    institutionId: "nubank",
    last4: null,
    product: "",
    closingDay: 28,
    dueDay: 5,
    creditLimit: "8000.00",
    payAccountId: null,
    currency: "BRL",
    brand: null,
  } as unknown as Card;
  it("refuses a day outside the month next to it, and keeps the rest typed", async () => {
    const spy = stubFetch(jsonResponse({}));
    renderUi(<CardForm card={card} accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.type(screen.getByLabelText("Produto"), "Crédito");
    await user.clear(screen.getByLabelText("Fecha no dia"));
    await user.type(screen.getByLabelText("Fecha no dia"), "38");
    await user.click(button("Salvar cartão"));
    expect(screen.getByText("Use um dia de 1 a 31")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText("Fecha no dia")).toHaveFocus(),
    );
    expect(screen.getByLabelText("Produto")).toHaveValue("Crédito");
    expect(spy).not.toHaveBeenCalled();
  });
  it("asks from which statement new days apply and saves only after the preview", async () => {
    const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void init;
      return String(input).endsWith("terms-preview")
        ? jsonResponse({ invoices: [] })
        : jsonResponse({ card: { ...card, version: 3, dueDay: 10 } });
    });
    vi.stubGlobal("fetch", spy);
    renderUi(
      <CardForm card={card} accounts={[]} cycles={["2026-12"]} today={today} />,
    );
    const user = userEvent.setup({ delay: null });
    const due = screen.getByLabelText("Vence no dia");
    await user.clear(due);
    await user.type(due, "10");
    expect(screen.getByLabelText(/Novas datas valem a partir/u)).toBeVisible();
    // The preview has not arrived: nothing is saved yet.
    await user.click(button("Salvar cartão"));
    expect(spy.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(
      false,
    );
    await screen.findByText(/Nenhuma fatura registrada muda/u);
    await user.click(button("Salvar cartão"));
    await waitFor(() =>
      expect(spy.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(
        true,
      ),
    );
    const patch = spy.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]!.body))).toMatchObject({
      action: "edit",
      version: 2,
      effectiveFromCycle: "2026-12",
      details: { closingDay: 28, dueDay: 10, creditLimit: "8000.00" },
    });
  });
  it("takes the limit away and keeps the statement terms untouched", async () => {
    const spy = stubFetch(jsonResponse({ card: { ...card, version: 3 } }));
    renderUi(<CardForm card={card} accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.clear(screen.getByRole("textbox", { name: "Limite" }));
    await user.click(button("Salvar cartão"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({ details: { creditLimit: null } });
    expect(sentBody(spy)).not.toHaveProperty("effectiveFromCycle");
  });
});

describe("an asset or debt, question by question", () => {
  it("turns answers into lines and sends the installments of the debt", async () => {
    const spy = stubFetch(jsonResponse({ item: { id: "item-1" } }, 201));
    renderUi(<NetWorthItemForm today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Uma dívida"));
    await user.click(button("Financiamento"));
    const name = screen.getByLabelText("Nome");
    expect(name).toHaveValue("Financiamento");
    await user.clear(name);
    await user.type(name, "Carro sintético{Enter}");
    await user.click(button("Continuar"));
    expect(screen.getByText("Informe o valor.")).toBeVisible();
    await user.type(screen.getByLabelText("Valor atual"), "24000{Enter}");
    await user.click(button("Sim, em parcelas"));
    await user.type(screen.getByLabelText("Valor da parcela"), "1200{Enter}");
    await user.type(screen.getByLabelText("Parcelas restantes"), "0{Enter}");
    expect(screen.getByText("Informe de 1 a 600.")).toBeVisible();
    await user.clear(screen.getByLabelText("Parcelas restantes"));
    await user.type(screen.getByLabelText("Parcelas restantes"), "3{Enter}");
    await user.click(
      screen.getByRole("gridcell", { name: /31 de dezembro de 2026/u }),
    );
    await heading("Confira e salve");
    expect(
      screen.getByText("A última parcela vence em 28 de fev. de 2027"),
    ).toBeVisible();
    await user.click(button("Salvar"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({
      side: "liability",
      kind: "financing",
      name: "Carro sintético",
      value: "24000.00",
      valueDate: today,
      principal: null,
      note: "",
      debt: {
        installmentAmount: "1200.00",
        installmentsRemaining: 3,
        nextDue: "2026-12-31",
        annualRate: null,
        nature: "informed",
      },
    });
  });
  it("asks again only what an answer changed", async () => {
    renderUi(<NetWorthItemForm today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Um bem"));
    await user.click(button("Veículo"));
    await user.click(button("Continuar"));
    await user.type(screen.getByLabelText("Valor atual"), "1{Enter}");
    await heading("Confira e salve");
    await user.click(button(/^Registrar/u));
    await user.click(button("Uma dívida"));
    await heading("Que tipo de dívida?");
    await user.click(button("Empréstimo"));
    // The value stays; the name followed the kind; only the installments are still open.
    await heading("Você paga em parcelas?");
    expect(button(/^Nome/u)).toHaveTextContent("Empréstimo");
    await user.click(button("Não"));
    await heading("Confira e salve");
  });
  it("updates the value on today's date, one line of a saved debt", async () => {
    const spy = stubFetch(jsonResponse({ item: { version: 6 } }));
    renderUi(
      <NetWorthItemForm
        today={today}
        item={{
          id: "item-1",
          version: 5,
          archived: false,
          side: "liability",
          kind: "loan",
          name: "Dívida sintética",
          value: "900.00",
          valueDate: "2026-10-01",
          principal: null,
          note: "",
          debt: null,
        }}
      />,
    );
    const user = userEvent.setup({ delay: null });
    await user.click(button(/^Falta pagar/u));
    const value = screen.getByLabelText("Valor atual");
    await user.clear(value);
    await user.type(value, "800");
    await user.click(button("Salvar"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/investments/items/item-1");
    expect(sentBody(spy)).toMatchObject({
      action: "edit",
      version: 5,
      details: {
        side: "liability",
        name: "Dívida sintética",
        value: "800.00",
        valueDate: today,
        debt: null,
      },
    });
  });
});

describe("a form of one screen", () => {
  const account = {
    id: "acc-1",
    version: 3,
    archived: false,
    nickname: "Conta sintética",
    institutionId: null,
    maskedIdentifier: null,
    type: "checking" as const,
    currency: "BRL" as const,
    favorite: false,
    sortOrder: 0,
  };
  const editing = (store = new EntityStore(), current = account) => {
    renderUi(
      inDialog(
        <AccountForm basePath="/app" apiPath="/api" account={current} />,
      ),
      { entityStore: store },
    );
    return userEvent.setup({ delay: null });
  };
  it("survives closing the dialog, and saving it undoes nothing done meanwhile", async () => {
    const spy = stubFetch(
      jsonResponse({ account: { ...account, version: 5 } }),
    );
    const store = new EntityStore();
    const user = editing(store);
    await user.click(button("Abrir"));
    await user.type(screen.getByLabelText("Nome"), " nova");
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    cleanup();
    // Another tab marked it as favorite.
    editing(store, { ...account, version: 4, favorite: true });
    await user.click(button("Abrir"));
    expect(screen.getByLabelText("Nome")).toHaveValue("Conta sintética nova");
    await user.click(button("Salvar conta"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(sentBody(spy)).toMatchObject({
      version: 4,
      details: { nickname: "Conta sintética nova", favorite: true },
    });
  });
});

describe("which bank", () => {
  const names = (group: string) =>
    within(screen.getAllByRole("group", { name: group }).at(-1)!)
      .getAllByRole("button")
      .map((option) => option.textContent.trim());
  const account = (nickname: string, institutionId: string | null) => ({
    id: nickname,
    nickname,
    institutionId,
    type: "checking" as const,
  });
  const cardGroup = "De que banco é o cartão?";
  const placeGroup = "Onde fica este dinheiro?";
  const search = () =>
    screen.getByRole("searchbox", { name: "Buscar banco pelo nome" });

  it("offers a card the banks the person already has, once each", async () => {
    renderUi(
      <CardForm
        today={today}
        accounts={[
          account("Salário", "nubank"),
          account("Poupança", "caixa"),
          account("Reserva", "nubank"),
          account("Carteira", null),
        ]}
      />,
    );
    // Then all the others, and the way out always at the foot.
    expect(names(cardGroup).slice(0, 3)).toEqual([
      "Caixa",
      "Nubank",
      "Banco do Brasil",
    ]);
    expect(new Set(names(cardGroup)).size).toBe(names(cardGroup).length);
    expect(names(cardGroup).at(-1)).toBe("Não está na lista");
    await userEvent.setup().click(button("Caixa"));
    expect(await screen.findByLabelText("Fecha no dia")).toBeVisible();
  });
  it("suggests the most used for a card when no account has a bank", () => {
    renderUi(<CardForm today={today} accounts={[account("Carteira", null)]} />);
    expect(names(cardGroup).slice(0, 6)).toEqual([
      "Caixa",
      "Nubank",
      "Bradesco",
      "Itaú",
      "Banco do Brasil",
      "Mercado Pago",
    ]);
  });
  it("suggests the most used and cash for an account, without taking the focus", () => {
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    expect(names(placeGroup).slice(0, 6)).toEqual([
      "Caixa",
      "Nubank",
      "Bradesco",
      "Itaú",
      "Banco do Brasil",
      "Mercado Pago",
    ]);
    expect(names(placeGroup).at(-1)).toBe("Dinheiro na mão ou outra");
    expect(search()).toBeVisible();
    expect(search()).not.toHaveFocus();
  });
  it("finds any bank by name, and Enter takes the only one left", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "a" } }, 201));
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    const user = userEvent.setup({ delay: null });
    await user.type(search(), "ita");
    expect(names(placeGroup)).toEqual(["Itaú", "Dinheiro na mão ou outra"]);
    await user.clear(search());
    await user.type(search(), "BNB{Enter}");
    await user.click(button("Conta corrente"));
    await user.click(button("Criar conta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      institutionId: "bnb",
      nickname: "Conta BNB",
    });
  });
  it("goes on with a bank nobody listed, asking its name", async () => {
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    const user = userEvent.setup({ delay: null });
    await user.type(search(), "Banco Sintético{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nenhum banco com esse nome. Siga com a última opção.",
    );
    expect(names(placeGroup)).toEqual(["Dinheiro na mão ou outra"]);
    await user.click(button("Dinheiro na mão ou outra"));
    await user.click(button("Conta corrente"));
    expect(await screen.findByLabelText("Nome")).toHaveValue("");
  });
});

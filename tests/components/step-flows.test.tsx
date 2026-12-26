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

describe("a card asked one thing at a time", () => {
  const upTo = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(button("Nubank"));
    await heading("Que dia a fatura vence?");
    await user.click(button("Dia 5"));
    await user.click(button("Dia 28"));
    await heading("Qual é o limite?");
  };
  it("builds the figure and sends what the old form sent", async () => {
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
            },
          ]}
        />,
      ),
    );
    const user = userEvent.setup({ delay: null });
    await user.click(button("Abrir"));
    expect(screen.getByText("Passo 1 de 5")).toBeVisible();
    expect(
      screen.getByRole("img", { name: "Cartão ainda em branco" }),
    ).toBeInTheDocument();
    await upTo(user);
    const limit = screen.getByLabelText("Limite do cartão");
    await waitFor(() => expect(limit).toHaveFocus());
    await user.type(limit, "800000{Enter}");
    await heading("Confira e salve");
    expect(
      screen.getByRole("img", {
        name: /Nubank, Cartão Nubank, fecha dia 28, vence dia 5 e limite R\$\s8\.000,00/u,
      }),
    ).toBeInTheDocument();
    // A purchase made today, on the 23rd, closes this month and is due in the next one.
    expect(
      screen.getByRole("list", { name: "Uma compra feita hoje" }),
    ).toHaveTextContent(/23 de dez.*28 de dez.*5 de jan/u);
    await user.click(button("Salvar cartão"));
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
    });
    await waitFor(() => expect(entries()).toBe(0));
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
    await upTo(user);
    await user.click(button("Pular por enquanto"));
    await user.click(button("Salvar cartão"));
    await screen.findByRole("alert");
    const go = vi
      .spyOn(window.history, "go")
      .mockImplementation(() => undefined);
    await user.click(button("Salvar cartão"));
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        expect.stringMatching(/^\/app\/cards\/[0-9a-f-]{36}$/u),
      ),
    );
    go.mockRestore();
    window.history.go(-entries());
  });
  it("adds a datum in the review, and refuses it there while it is wrong", async () => {
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await upTo(user);
    await user.click(button("Pular por enquanto"));
    await user.click(button("Final do cartão"));
    await user.type(screen.getByLabelText("Final do cartão"), "123");
    // Leaving the field is enough to hear it; there is nothing to confirm.
    await user.tab();
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    expect(screen.getByText("Use exatamente quatro dígitos.")).toBeVisible();
    await user.type(screen.getByLabelText("Final do cartão"), "4{Enter}");
    expect(button(/^Final do cartão/u)).toHaveTextContent("1234");
  });
  it("refuses a limit of zero next to the limit, before the server does", async () => {
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await upTo(user);
    await user.type(screen.getByLabelText("Limite do cartão"), "0{Enter}");
    expect(
      await screen.findByText("Informe um limite maior que zero."),
    ).toBeVisible();
    expect(screen.getByLabelText("Limite do cartão")).toBeInvalid();
    expect(
      screen.queryByRole("heading", { name: "Confira e salve" }),
    ).toBeNull();
  });
  it("keeps the limit out of the figure while values are hidden", async () => {
    renderUi(<CardForm accounts={[]} today={today} />, { hidden: true });
    const user = userEvent.setup({ delay: null });
    await upTo(user);
    await user.type(screen.getByLabelText("Limite do cartão"), "800000{Enter}");
    await heading("Confira e salve");
    expect(document.body.textContent).not.toMatch(/8\.000/u);
    expect(
      screen.getByRole("img", { name: /limite Valor oculto/u }),
    ).toBeInTheDocument();
  });
  it("walks the days with the arrows, with one stop for Tab", async () => {
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    button("Dia 1").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}{Enter}");
    await heading("E que dia ela fecha?");
    expect(button("Dia 3, vence")).toBeVisible();
  });
  it("asks in English with the same meaning", async () => {
    renderUi(<CardForm accounts={[]} today={today} />, { locale: "en" });
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    await user.click(button("Day 5"));
    await user.click(button("Day 28"));
    await user.click(button("Skip for now"));
    expect(
      screen.getByRole("img", {
        name: "Card so far: Nubank, Nubank card, closes on day 28, due on day 5",
      }),
    ).toBeInTheDocument();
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
    await user.click(button("Dia 5"));
    await waitFor(() => expect(entries()).toBe(3));
    window.history.back();
    await heading("Que dia a fatura vence?");
    expect(button("Dia 5")).toHaveAttribute("aria-pressed", "true");
    window.history.back();
    await heading("De que banco é o cartão?");
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(entries()).toBe(0);
  });
  it("goes back from the header and leaves no entry behind when it closes", async () => {
    const { user } = await open();
    await user.click(button("Nubank"));
    await user.click(button("Voltar uma etapa"));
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
    await user.click(button("Dia 5"));
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button("Abrir"));
    await heading("E que dia ela fecha?");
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
    await heading("Que dia a fatura vence?");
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
    await user.click(button("Salvar conta"));
    await screen.findByRole("alert");
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button("Abrir"));
    await user.click(button("Salvar conta"));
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
    await user.click(button(/^Fatura/u));
    const due = screen.getByLabelText("Dia de vencimento");
    await user.clear(due);
    await user.type(due, "10");
    expect(screen.getByLabelText(/Novas datas valem a partir/u)).toBeVisible();
    // The preview has not arrived: nothing is saved yet.
    await user.click(button("Salvar"));
    expect(spy.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(
      false,
    );
    await screen.findByText(/Nenhuma fatura registrada muda/u);
    await user.click(button("Salvar"));
    expect(await screen.findByText("Cartão salvo.")).toBeVisible();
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
    await user.click(button(/^Limite/u));
    await user.clear(screen.getByLabelText("Limite do cartão"));
    await user.click(button("Salvar"));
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
    await user.type(screen.getByLabelText("Valor atual"), "2400000{Enter}");
    await user.click(button("Sim, em parcelas"));
    await user.type(screen.getByLabelText("Valor da parcela"), "120000{Enter}");
    await user.type(screen.getByLabelText("Parcelas restantes"), "0{Enter}");
    expect(screen.getByText("Informe de 1 a 600.")).toBeVisible();
    await user.clear(screen.getByLabelText("Parcelas restantes"));
    await user.type(screen.getByLabelText("Parcelas restantes"), "3{Enter}");
    await user.click(
      screen.getByRole("gridcell", { name: /31 de dezembro de 2026/u }),
    );
    await heading("Confira e salve");
    expect(
      screen.getByText("A última parcela vence em 28 de fev. de 2027."),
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
    await user.type(screen.getByLabelText("Valor atual"), "100{Enter}");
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
    await user.type(value, "80000");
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

describe("a line left open", () => {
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
  const editing = (store = new EntityStore()) => {
    renderUi(
      inDialog(
        <AccountForm basePath="/app" apiPath="/api" account={account} />,
      ),
      { entityStore: store },
    );
    return userEvent.setup({ delay: null });
  };
  it("goes along when the whole is saved, and is refused with it", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "a" } }, 201));
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    await user.click(button(/^Final da conta/u));
    const ending = screen.getByLabelText("Finais da conta (opcional)");
    await user.type(ending, "1");
    await user.click(button("Salvar conta"));
    expect(spy).not.toHaveBeenCalled();
    expect(ending).toBeInvalid();
    await user.type(ending, "234");
    await user.click(button("Salvar conta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({ maskedIdentifier: "1234" });
  });
  it("is confirmed by opening the next one while creating", async () => {
    renderUi(<CardForm accounts={[]} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    await user.click(button("Dia 5"));
    await user.click(button("Dia 28"));
    await user.click(button("Pular por enquanto"));
    await user.click(button("Final do cartão"));
    await user.type(screen.getByLabelText("Final do cartão"), "1234");
    await user.click(button("Produto"));
    expect(button(/^Final do cartão/u)).toHaveTextContent("1234");
    expect(screen.getByLabelText(/^Produto/u)).toHaveFocus();
  });
  it("waits for a decision when each line is saved alone, and saves nothing by itself", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = editing();
    await user.click(button("Abrir"));
    await user.click(button(/^Nome/u));
    await user.type(screen.getByLabelText("Nome da conta"), " nova");
    await user.click(button("Final da conta"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Salve ou cancele esta alteração antes de abrir outra.",
    );
    expect(screen.getByLabelText("Nome da conta")).toHaveFocus();
    expect(spy).not.toHaveBeenCalled();
    await user.click(button("Cancelar"));
    await user.click(button("Final da conta"));
    expect(screen.getByLabelText("Finais da conta (opcional)")).toHaveFocus();
  });
  it("opens the menu of a choice at once, and what is picked already counts", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "a" } }, 201));
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Nubank"));
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Poupança" }));
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Poupança",
    );
    // A name counts as soon as its field is left, without a button of its own.
    await user.click(button(/^Nome/u));
    const name = screen.getByLabelText("Nome da conta");
    await user.clear(name);
    await user.type(name, "Reserva sintética");
    await user.tab();
    expect(
      screen.getByRole("region", { name: "Como a conta vai aparecer" }),
    ).toHaveTextContent("Reserva sintética");
    expect(spy).not.toHaveBeenCalled();
    await user.click(button("Salvar conta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      nickname: "Reserva sintética",
      type: "savings",
    });
  });
  it("saves a choice of an account that exists when it is picked", async () => {
    const spy = stubFetch(
      jsonResponse({ account: { ...account, version: 4, type: "savings" } }),
    );
    const user = editing();
    await user.click(button("Abrir"));
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Poupança" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(sentBody(spy)).toMatchObject({
      version: 3,
      details: { type: "savings" },
    });
  });
  it("survives closing the dialog, and saving it undoes nothing done meanwhile", async () => {
    const spy = stubFetch(
      jsonResponse({ account: { ...account, version: 4, favorite: true } }),
    );
    const user = editing();
    await user.click(button("Abrir"));
    await user.click(button(/^Nome/u));
    await user.type(screen.getByLabelText("Nome da conta"), " nova");
    await user.click(button("Fechar"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button("Abrir"));
    expect(screen.getByLabelText("Nome da conta")).toHaveValue(
      "Conta sintética nova",
    );
    await user.click(button("Favorita"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button("Salvar")).toBeEnabled());
    await user.click(button("Salvar"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1)).toMatchObject({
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
    expect(names(cardGroup)).toEqual(["Caixa", "Nubank", "Outro banco"]);
    await userEvent.setup().click(button("Caixa"));
    await heading("Que dia a fatura vence?");
  });
  it("suggests the most used for a card when no account has a bank", () => {
    renderUi(<CardForm today={today} accounts={[account("Carteira", null)]} />);
    expect(names(cardGroup)).toEqual([
      "Caixa",
      "Nubank",
      "Bradesco",
      "Itaú",
      "Banco do Brasil",
      "Mercado Pago",
      "Outro banco",
    ]);
  });
  it("suggests the most used and cash for an account, without taking the focus", () => {
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    expect(names(placeGroup)).toEqual([
      "Caixa",
      "Nubank",
      "Bradesco",
      "Itaú",
      "Banco do Brasil",
      "Mercado Pago",
      "Dinheiro vivo",
      "Outro banco",
    ]);
    expect(search()).toBeVisible();
    expect(search()).not.toHaveFocus();
  });
  it("finds any bank by name, and Enter takes the only one left", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "a" } }, 201));
    renderUi(<AccountForm basePath="/app" apiPath="/api" />);
    const user = userEvent.setup({ delay: null });
    await user.type(search(), "ita");
    expect(names(placeGroup)).toEqual(["Itaú", "Não está na lista"]);
    await user.clear(search());
    await user.type(search(), "dinheiro");
    expect(names(placeGroup)).toEqual(["Dinheiro vivo", "Não está na lista"]);
    await user.clear(search());
    await user.type(search(), "BNB{Enter}");
    await user.click(button("Salvar conta"));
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
      "Nenhum banco com esse nome na lista.",
    );
    expect(names(placeGroup)).toEqual(["Seguir com outro banco"]);
    await user.click(button("Seguir com outro banco"));
    expect(await screen.findByLabelText("Nome da conta")).toBeVisible();
  });
  it("opens the whole list and leads the keyboard to it", async () => {
    renderUi(<CardForm today={today} accounts={[account("A", "caixa")]} />);
    const user = userEvent.setup({ delay: null });
    await user.click(button("Outro banco"));
    expect(names(cardGroup)).toHaveLength(19);
    expect(names(cardGroup).at(-1)).toBe("Não está na lista");
    expect(button("Banco do Brasil")).toHaveFocus();
  });
});

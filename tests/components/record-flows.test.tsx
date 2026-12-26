import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import { EntityStore } from "@/lib/entity-store";
import { ObligationForm } from "@/modules/cards/components/obligation-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { RateForm } from "@/modules/currencies/components/rate-form";
import { BudgetEditor } from "@/modules/planning/components/budget-editor";
import { GoalEditor } from "@/modules/planning/components/goal-editor";
import { RecurrenceEditor } from "@/modules/planning/components/recurrence-editor";
import { StartReconciliationForm } from "@/modules/reconciliation/components/start-form";
import { NewRecordForm } from "@/modules/sharing/components/new-record";
import { Modal } from "@/modules/transactions/components/modal";
import { RuleEditor } from "@/modules/transactions/components/rules";
import { syntheticEntries } from "./entities";
import {
  jsonResponse,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

const now = "2026-12-23";
const [account, food, home] = [1, 2, 3].map(
  (digit) => `00000000-0000-4000-8000-${String(digit).padStart(12, "0")}`,
) as [string, string, string];
const categories = [
  { id: food, name: "Alimentação sintética" },
  { id: home, name: "Moradia sintética" },
];
const accounts = [{ id: account, nickname: "Corrente sintética" }];
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const heading = (name: string) => screen.findByRole("heading", { name });
const review = () => heading("Confira e salve");
const day = (name: RegExp) => screen.getByRole("gridcell", { name });
const start = () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${now}T15:00:00Z`) });
  return userEvent.setup({ delay: null });
};
/** The store this tab would have: what was spent is read from it, without a request. */
const spending = async (...items: [string, string, string][]) => {
  const store = new EntityStore();
  const entries = syntheticEntries(
    ...items.map(([date, amount, categoryId]) => ({
      date,
      amount,
      categoryId,
      accountId: account,
    })),
  );
  serveEntities({ "ledger.entries": entries });
  await store.ensure([
    "ledger.entries",
    "ledger.labels",
    "ledger.rates",
    "cards.charges",
  ]);
  return store;
};
const quarter = () =>
  spending(
    ["2026-09-10", "100.00", food],
    ["2026-10-10", "200.00", food],
    ["2026-11-10", "330.00", food],
    ["2026-11-11", "900.00", home],
  );

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a recurrence written as a sentence", () => {
  const form = (
    props: Partial<React.ComponentProps<typeof RecurrenceEditor>> = {},
  ) => (
    <RecurrenceEditor
      mode="create"
      id={crypto.randomUUID()}
      accounts={accounts}
      categories={categories}
      today={now}
      {...props}
    />
  );
  const sentence = () =>
    screen
      .getByText(
        (_, element) =>
          element?.tagName === "P" &&
          /^(Pago ou recebo|Pay or receive)/u.test(element.textContent),
      )
      .textContent.replace(
        /(Pago ou recebo|Nome|Repetição|Valor|Início|Conta): /gu,
        "",
      )
      .replace(/(Pay or receive|Name|Repeats|Amount|Start|Account): /gu, "")
      .replace(/\u00a0/gu, " ");
  it("completes the sentence and sends what the old form sent", async () => {
    const spy = stubFetch(jsonResponse({ recurrence: { id: "r" } }, 201));
    const user = start();
    renderUi(form());
    expect(sentence()).toBe(
      "Pago o quê? todo mês, no valor de quanto?, a partir de quando?, pela conta Corrente sintética.",
    );
    await user.type(screen.getByLabelText("Nome"), "Aluguel sintético");
    await user.type(screen.getByLabelText("Valor"), "150000{Enter}");
    await heading("Quando vence a próxima?");
    await user.click(day(/31 de dezembro de 2026/u));
    await review();
    expect(sentence()).toBe(
      "Pago Aluguel sintético todo mês, no valor de R$ 1.500,00, a partir de 31 de dez., pela conta Corrente sintética.",
    );
    expect(screen.getByText(/^Próximas datas/u)).toHaveTextContent(
      "Próximas datas: 31 de dez., 31 de jan. de 2027 e 28 de fev. de 2027.",
    );
    await user.click(button("Salvar recorrência"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/planning/recurrences");
    expect(sentBody(spy)).toEqual({
      name: "Aluguel sintético",
      kind: "expense",
      amount: "1500.00",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: "2026-12-31",
      endDate: null,
      accountId: account,
      categoryId: null,
      active: true,
    });
  });
  it("changes any gap by touching it, and refuses an interval that does not exist", async () => {
    const user = start();
    renderUi(form());
    await user.click(button(/^Pago ou recebo/u));
    await user.click(button("Recebo um valor"));
    await heading("O que você recebe, e quanto?");
    await user.click(button(/^Repetição/u));
    await user.click(button("Outro intervalo"));
    const interval = screen.getByLabelText("Repete a cada");
    await user.clear(interval);
    await user.type(interval, "37{Enter}");
    expect(screen.getByText("Use um número de 1 a 36.")).toBeVisible();
    await user.clear(interval);
    await user.type(interval, "3{Enter}");
    await heading("O que você recebe, e quanto?");
    expect(sentence()).toMatch(/^Recebo o quê\? a cada 3 meses, .*na conta/u);
  });
  it("is one sentence of its own in English, with values hidden when asked", async () => {
    const user = start();
    renderUi(
      form({
        prefill: {
          name: "Synthetic gym",
          amount: "90.00",
          amountType: "estimated",
          startDate: "2027-01-05",
        },
      }),
      { locale: "en", hidden: true },
    );
    // A suggestion already answers everything: it opens at the review.
    await heading("Check and save");
    expect(sentence()).toMatch(
      /^I pay Synthetic gym every month, about .+ each time, starting Jan 5, 2027, from Corrente sintética\.$/u,
    );
    expect(document.body.textContent).not.toContain("90.00");
    await user.click(button(/^Amount/u));
    await heading("What do you pay, and how much?");
  });
  it("changes one line of a saved one, and only the future when asked", async () => {
    const recurrence = {
      id: "rec-1",
      version: 4,
      name: "Aluguel sintético",
      kind: "expense",
      amount: "1500.00",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: "2026-01-10",
      endDate: null,
      accountId: account,
      categoryId: food,
      active: false,
    } as const;
    const spy = stubFetch(
      jsonResponse({ recurrence: { ...recurrence, version: 5 } }),
    );
    const user = start();
    const view = renderUi(form({ mode: "edit", recurrence }));
    await user.click(button(/^Repetição/u));
    const interval = screen.getByLabelText("Repete a cada");
    await user.clear(interval);
    await user.type(interval, "2");
    await user.click(button("Salvar"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(sentBody(spy)).toMatchObject({
      action: "edit",
      version: 4,
      details: { interval: 2, categoryId: food, active: false },
    });
    view.unmount();

    renderUi(form({ mode: "future", recurrence }));
    const amount = screen.getByLabelText("Valor");
    expect(amount).toHaveValue("1.500,00");
    await user.clear(amount);
    await user.type(amount, "160000{Enter}");
    await heading("A partir de quando?");
    await user.click(day(/31 de dezembro de 2026/u));
    await review();
    expect(
      screen.getByText(/antes de 31 de dez\. continuam como estão/u),
    ).toBeVisible();
    await user.click(button("Alterar a série futura"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1]![1]!.method).toBe("PATCH");
    expect(sentBody(spy, 1)).toMatchObject({
      action: "changeFuture",
      version: 4,
      from: "2026-12-31",
      details: {
        amount: "1600.00",
        startDate: "2026-01-10",
        categoryId: food,
        active: false,
      },
    });
  });
});

describe("a goal, a yearly bill and a reserve", () => {
  const open = (entityStore = new EntityStore()) => {
    const user = start();
    renderUi(<GoalEditor accounts={accounts} categories={categories} />, {
      entityStore,
    });
    return user;
  };
  it("says how much to set aside a month before saving a goal", async () => {
    const spy = stubFetch(jsonResponse({ goal: { id: "g" } }, 201));
    const user = open();
    await user.click(button(/^Juntar para algo/u));
    await user.type(screen.getByLabelText("Nome"), "Viagem{Enter}");
    await user.type(screen.getByLabelText("Valor alvo"), "0{Enter}");
    expect(screen.getByText("Informe um valor maior que zero.")).toBeVisible();
    await user.type(screen.getByLabelText("Valor alvo"), "120000{Enter}");
    await heading("Até quando?");
    await user.click(button(/^Em 6 meses/u));
    await review();
    expect(screen.getByText(/^Guarde por mês/u)).toHaveTextContent(
      /R\$\s200,00 durante 6 meses, para chegar a R\$\s1\.200,00/u,
    );
    await user.click(button("Salvar meta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({
      kind: "goal",
      name: "Viagem",
      target: "1200.00",
      deadline: "2027-06-23",
      priority: 2,
      accountId: null,
      categoryId: null,
      emergencyMonths: null,
      essentialCategoryIds: [],
      essentialMonthly: null,
    });
  });
  it("takes a goal without a deadline, and asks a yearly bill for its due date", async () => {
    const user = open();
    await user.click(button(/^Juntar para algo/u));
    await user.type(screen.getByLabelText("Nome"), "Carro{Enter}");
    await user.type(screen.getByLabelText("Valor alvo"), "120000{Enter}");
    await user.click(button("Sem prazo"));
    await review();
    expect(button(/^Prazo/u)).toHaveTextContent("Sem prazo");
    expect(screen.getByText(/^Sem prazo, você guarda/u)).toBeVisible();
    await user.click(button(/^Tipo/u));
    await user.click(button(/^Pagar uma conta/u));
    await heading("Quando vence?");
    await user.click(day(/31 de dezembro de 2026/u));
    await review();
  });
  it("sizes the reserve from the categories, and refuses it without a base", async () => {
    const store = await quarter();
    const spy = stubFetch(jsonResponse({ goal: { id: "g" } }, 201));
    const user = open(store);
    await user.click(button(/^Ter uma reserva/u));
    await user.click(button("6 meses"));
    await user.click(button("Continuar"));
    expect(
      screen.getByText("Escolha ao menos uma categoria ou informe um valor."),
    ).toBeVisible();
    const boxes = screen.getAllByRole("checkbox");
    // The dearest in a usual month comes first.
    expect(boxes[0]).toHaveAccessibleName("Moradia sintética");
    await user.click(boxes[0]!);
    expect(screen.getByRole("status")).toHaveTextContent(
      /300,00.*× 6.*1\.800,00/u,
    );
    await user.click(button("Continuar"));
    await review();
    expect(button(/^Nome/u)).toHaveTextContent("Reserva de emergência");
    await user.click(button("Salvar meta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      kind: "emergency",
      name: "Reserva de emergência",
      target: null,
      emergencyMonths: 6,
      essentialCategoryIds: [home],
      essentialMonthly: null,
    });
  });
  it("takes a typed base instead of categories, and any number of months", async () => {
    const user = open();
    await user.click(button(/^Ter uma reserva/u));
    await user.click(button("Outro número"));
    await user.type(screen.getByLabelText(/^Meses/u), "61{Enter}");
    expect(screen.getByText("Use um número de 1 a 60.")).toBeVisible();
    await user.type(screen.getByLabelText(/^Meses/u), "{Backspace}{Enter}");
    await user.click(button("Prefiro informar um valor"));
    await user.type(
      screen.getByLabelText("Quanto você gasta em um mês"),
      "100000{Enter}",
    );
    await review();
    expect(screen.getByRole("status")).toHaveTextContent(/6\.000,00/u);
  });
});

describe("a limit over the last three months", () => {
  const form = (limited: (string | null)[] = []) => (
    <BudgetEditor
      categories={categories}
      defaultMonth="2026-12"
      limited={limited}
    />
  );
  it("shows what each category costs and what the limit would do", async () => {
    const store = await quarter();
    const spy = stubFetch(jsonResponse({ budget: { id: "b" } }, 201));
    const user = start();
    renderUi(form([home]), { entityStore: store });
    expect(button(/^Moradia sintética/u)).toHaveTextContent("Já tem limite");
    expect(button(/^Alimentação sintética/u)).toHaveTextContent(/210,00/u);
    await user.click(button(/^Alimentação sintética/u));
    await heading("Quanto por mês em Alimentação sintética?");
    const limit = screen.getByLabelText("Limite");
    await user.type(limit, "0{Enter}");
    expect(screen.getByText("Informe um limite maior que zero.")).toBeVisible();
    await user.type(limit, "20000");
    expect(
      screen.getByText("Um dos três últimos meses passaria deste limite."),
    ).toBeVisible();
    expect(
      within(
        screen.getByRole("list", { name: "Gasto nos três últimos meses" }),
      ).getAllByRole("listitem"),
    ).toHaveLength(3);
    await user.click(button(/^Usar a média/u));
    expect(limit).toHaveValue("210,00");
    await user.click(button("Continuar"));
    await review();
    await user.click(button("Salvar orçamento"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({
      name: "Alimentação sintética",
      categoryId: food,
      limit: "210.00",
      startMonth: "2026-12",
      carryOver: "reset",
      cardBase: "commitments",
      alertPercent: 80,
    });
  });
  it("finds a category by its name when there are many", async () => {
    const user = start();
    renderUi(
      <BudgetEditor
        defaultMonth="2026-12"
        categories={Array.from({ length: 30 }, (_, index) => ({
          id: `00000000-0000-4000-8000-${String(index + 10).padStart(12, "0")}`,
          name: `Categoria ${index + 1}`,
        }))}
      />,
    );
    await user.type(screen.getByRole("searchbox"), "29");
    expect(button("Categoria 29")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Categoria 3" })).toBeNull();
  });
  it("hides every amount, and says so when there is nothing to compare", async () => {
    const user = start();
    const view = renderUi(form(), {
      entityStore: await quarter(),
      hidden: true,
    });
    await user.click(button(/^Alimentação sintética/u));
    expect(document.body.textContent).not.toMatch(/210,00|330,00/u);
    view.unmount();
    renderUi(form());
    await user.click(button(/^Geral/u));
    expect(
      screen.getByText("Ainda não há gastos aqui para comparar."),
    ).toBeVisible();
  });
});

describe("the other records, question by question", () => {
  it("splits an expense, keeping what was typed when the type changes", async () => {
    const spy = stubFetch(jsonResponse({ expense: { id: "e" } }, 201));
    const user = start();
    renderUi(
      <NewRecordForm today={now} people={["Bia sintética"]} entries={[]} />,
    );
    await user.click(button("Dividir uma despesa"));
    await user.type(screen.getByLabelText("Total"), "10001{Enter}");
    await user.type(screen.getByLabelText("Descrição"), "Jantar");
    await user.click(button(/^Tipo de registro/u));
    await user.click(button("Registrar um valor entre pessoas"));
    await user.click(button("Vou pagar"));
    await user.type(screen.getByLabelText("Nome da pessoa"), "Rascunho{Enter}");
    await user.click(button(/^Tipo de registro/u));
    await user.click(button("Dividir uma despesa"));
    expect(screen.getByLabelText("Descrição")).toHaveValue("Jantar");
    await user.click(button("Continuar"));
    await user.click(button("Continuar"));
    expect(screen.getByText("Escreva o nome da pessoa.")).toBeVisible();
    await user.type(
      screen.getByLabelText("Nome da pessoa 1"),
      "Bia sintética{Enter}",
    );
    await heading("Quem pagou a conta?");
    await user.click(button("Bia sintética"));
    await review();
    await user.click(button("Salvar acerto"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/sharing");
    expect(sentBody(spy)).toMatchObject({
      total: "100.01",
      description: "Jantar",
      paidBy: "Bia sintética",
      participants: [{ person: "__me__" }, { person: "Bia sintética" }],
    });
  });
  it("records an amount between two people with who owes whom", async () => {
    const spy = stubFetch(jsonResponse({ obligation: { id: "o" } }, 201));
    const user = start();
    renderUi(<NewRecordForm today={now} people={[]} entries={[]} />);
    await user.click(button(/Recomeçar|Registrar um valor/u));
    if (screen.queryByRole("button", { name: /^Registrar um valor/u }))
      await user.click(button(/^Registrar um valor/u));
    await user.click(button("Vou receber"));
    await user.type(screen.getByLabelText("Nome da pessoa"), "Léo{Enter}");
    await user.type(screen.getByLabelText("Valor"), "4200{Enter}");
    await user.type(screen.getByLabelText("Descrição"), "Livro{Enter}");
    await review();
    expect(screen.getByText(/^Léo deve a você desde/u)).toBeVisible();
    await user.click(button("Salvar acerto"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/sharing/obligations");
    expect(sentBody(spy)).toMatchObject({
      debtor: "Léo",
      creditor: "__me__",
      amount: "42.00",
      date: now,
    });
  });
  it("shows the charges of an invoice paid in installments, never above what is open", async () => {
    const spy = stubFetch(jsonResponse({ obligation: { id: "o" } }, 201));
    const user = start();
    renderUi(
      <ObligationForm cardId="card-1" cycle="2026-11" outstanding="1000.00" />,
    );
    await user.click(screen.getAllByRole("button")[0]!);
    const financed = screen.getByLabelText("Valor financiado");
    expect(financed).toHaveValue("1.000,00");
    await user.type(financed, "0{Enter}");
    expect(financed).toBeInvalid();
    await user.type(financed, "{Backspace}{Enter}");
    await user.type(
      screen.getByLabelText("Quantidade de parcelas"),
      "{Control>}a{/Control}10{Enter}",
    );
    await user.type(
      screen.getByLabelText(/^Valor de cada parcela/u),
      "12000{Enter}",
    );
    await review();
    expect(screen.getByText("Encargos").closest("div")).toHaveTextContent(
      /200,00/u,
    );
    await user.click(button("Salvar registro"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      cycle: "2026-11",
      firstCycle: "2026-12",
      financedAmount: "1000.00",
      installments: 10,
      installmentAmount: "120.00",
    });
  });
  it("starts a comparison with the balance of the statement, negative included", async () => {
    const spy = stubFetch(jsonResponse({ reconciliation: { id: "rec" } }, 201));
    const user = start();
    renderUi(
      <StartReconciliationForm
        accounts={[
          {
            id: account,
            nickname: "Corrente sintética",
            currency: "BRL",
            type: "checking",
            institutionId: null,
            maskedIdentifier: null,
          } as never,
        ]}
        withoutReference={[account]}
        defaultFrom="2026-11-01"
        defaultTo="2026-11-30"
      />,
    );
    expect(screen.getByRole("note")).toBeVisible();
    await user.type(screen.getByRole("textbox", { name: /^Saldo/u }), "-1050");
    await user.click(button("Continuar"));
    await review();
    await user.click(button("Iniciar conciliação"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({
      requestId: expect.any(String),
      accountId: account,
      from: "2026-11-01",
      to: "2026-11-30",
      statementBalance: "-10.50",
      note: "",
    });
  });
  it("asks only the rate when the currency is known", async () => {
    const spy = stubFetch(jsonResponse({ rate: { id: "x" } }, 201));
    const user = start();
    renderUi(<RateForm today={now} initialCurrency="USD" />);
    await user.type(
      screen.getByRole("textbox", { name: /^Quanto vale 1 dólar/u }),
      "5,4321",
    );
    await user.click(button("Salvar taxa"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      currency: "USD",
      rate: "5.4321",
      date: now,
    });
  });
  it("asks a rule for its text and what it does, and removes a saved one", async () => {
    const spy = stubFetch(jsonResponse({ rule: { id: "r" } }, 201));
    const user = start();
    const editor = (rule?: React.ComponentProps<typeof RuleEditor>["rule"]) => (
      <RuleEditor
        rule={rule}
        labels={
          [
            { id: food, type: "category", name: "Alimentação", icon: null },
          ] as never
        }
        accounts={[]}
        onSaved={() => undefined}
        onRemoved={() => undefined}
      />
    );
    renderUi(editor());
    await user.type(screen.getByRole("textbox"), "MERCADO SINTETICO{Enter}");
    await user.click(button("Alimentação"));
    await review();
    await user.click(button("Salvar regra"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      name: "MERCADO SINTETICO",
      matchValue: "MERCADO SINTETICO",
      setCategoryId: food,
      renameTo: null,
      addTagIds: [],
    });
  });
});

describe("a flow in a dialog the screen opens by itself", () => {
  it("goes back one step and closes without leaving steps in the history", async () => {
    const closed = vi.fn();
    const user = userEvent.setup({ delay: null });
    const depth = () =>
      (window.history.state as { flowStep?: { step: number } } | null)?.flowStep
        ?.step ?? 0;
    renderUi(
      <Modal title="Nova conta" onClose={closed}>
        <AccountForm basePath="/app" apiPath="/api" />
      </Modal>,
    );
    await user.click(button("Nubank"));
    await waitFor(() => expect(depth()).toBe(2));
    window.history.back();
    await heading("Onde fica este dinheiro?");
    await user.click(button("Fechar"));
    await waitFor(() => expect(closed).toHaveBeenCalled());
    await waitFor(() => expect(depth()).toBe(0));
  });
  it("keeps the dialog of a normal form as it was", () => {
    renderUi(
      <FormDialog title="Simples" triggerLabel="Abrir" defaultOpen>
        <p>Conteúdo</p>
      </FormDialog>,
    );
    expect(
      screen.queryByRole("button", { name: "Voltar uma etapa" }),
    ).toBeNull();
  });
});

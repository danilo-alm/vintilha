import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import { EntityStore } from "@/lib/entity-store";
import { ObligationForm } from "@/modules/cards/components/obligation-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { RateForm } from "@/modules/currencies/components/rate-form";
import { BudgetEditor } from "@/modules/planning/components/budget-editor";
import {
  GoalContribution,
  GoalEditor,
} from "@/modules/planning/components/goal-editor";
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
  { id: food, name: "Alimentação sintética", icon: "food" as const },
  { id: home, name: "Moradia sintética", icon: "home" as const },
];
const accounts = [
  {
    id: account,
    nickname: "Corrente sintética",
    type: "checking" as const,
    institutionId: null,
  },
];
const enter = async (
  user: ReturnType<typeof start>,
  label: string | RegExp,
  text: string,
) => {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  await user.type(field, text);
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const heading = (name: string) => screen.findByRole("heading", { name });
const review = () => heading("Confira e salve");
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
  it("opens one gap after the other and says when the first one shows up", async () => {
    const spy = stubFetch(jsonResponse({ recurrence: { id: "r" } }, 201));
    const user = start();
    renderUi(form());
    expect(sentence()).toBe(
      "Pago o quê? todo mês a partir de quando? o valor de quanto? pela Corrente sintética",
    );
    // Nothing answered yet: the gap says so, and nothing is sent.
    await user.click(button("Continuar"));
    expect(screen.getByLabelText("O que você paga?")).toBeInvalid();
    await user.type(
      screen.getByLabelText("O que você paga?"),
      "Aluguel sintético{Enter}",
    );
    await user.type(
      screen.getByLabelText("Quando vence a próxima?"),
      "10012027{Enter}",
    );
    await user.type(screen.getByLabelText("Valor"), "1500");
    expect(sentence()).toBe(
      "Pago Aluguel sintético todo mês no dia 10 o valor de R$ 1.500,00 pela Corrente sintética",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /^A primeira aparece em 11 de jan\. de 2027, porque dia 10 é domingo\.$/u,
    );
    await user.click(button("Criar recorrência"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/planning/recurrences");
    expect(sentBody(spy)).toEqual({
      name: "Aluguel sintético",
      kind: "expense",
      amount: "1500.00",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: "2027-01-10",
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
    await user.click(button(/^Repetição/u));
    await user.click(button("Outro intervalo"));
    await enter(user, "Repete a cada", "37");
    await user.click(button("Continuar"));
    expect(screen.getByText("Use um número de 1 a 36.")).toBeVisible();
    await enter(user, "Repete a cada", "3");
    await user.click(button("Continuar"));
    expect(screen.getByLabelText("O que você recebe?")).toBeVisible();
    expect(sentence()).toMatch(/^Recebo o quê\? a cada 3 meses .*na Corrente/u);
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
    // A suggestion already answers everything: it can be created right away.
    expect(button("Create recurring item")).toBeEnabled();
    expect(sentence()).toMatch(
      /^I pay Synthetic gym every month on day 5 about .+ from Corrente sintética$/u,
    );
    await user.click(button(/^Name/u));
    expect(document.body.textContent).not.toContain("90.00");
    expect(screen.getByLabelText("What do you pay?")).toHaveValue(
      "Synthetic gym",
    );
  });
  it("changes one part of a saved one, and only the future when asked", async () => {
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
    await user.click(button("Outro intervalo"));
    await enter(user, "Repete a cada", "2");
    await user.click(button("Salvar alterações"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(sentBody(spy)).toMatchObject({
      action: "edit",
      version: 4,
      details: { interval: 2, categoryId: food, active: false },
    });
    view.unmount();

    renderUi(form({ mode: "future", recurrence }));
    expect(screen.getByLabelText("Valor")).toHaveValue("1.500,00");
    await enter(user, "Valor", "1600");
    await user.click(button("Alterar a série futura"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1]![1]!.method).toBe("PATCH");
    expect(sentBody(spy, 1)).toMatchObject({
      action: "changeFuture",
      version: 4,
      from: now,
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
    await user.type(screen.getByLabelText("Nome"), "Viagem");
    await user.click(button("Criar meta"));
    expect(screen.getByText("Informe um valor maior que zero.")).toBeVisible();
    await user.type(screen.getByLabelText("Quanto precisa?"), "1200");
    await user.click(screen.getByRole("combobox", { name: "Até quando" }));
    await user.click(
      await screen.findByRole("option", { name: /^Em 6 meses/u }),
    );
    expect(document.body).toHaveTextContent(/R\$\s200,00 por mês/u);
    await user.click(button("Criar meta"));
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
  it("takes a goal without a date, but a yearly bill needs its own", async () => {
    const spy = stubFetch(jsonResponse({ goal: { id: "g" } }, 201));
    const user = open();
    await user.click(button(/^Pagar uma conta/u));
    await user.type(screen.getByLabelText("Nome"), "IPVA");
    await user.type(screen.getByLabelText("Quanto precisa?"), "1200");
    await user.click(button("Criar meta"));
    expect(screen.getByText("Escolha a data do vencimento.")).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
    await user.click(button("Voltar"));
    await user.click(button(/^Juntar para algo/u));
    // What was typed stays when the kind changes.
    expect(screen.getByLabelText("Nome")).toHaveValue("IPVA");
    await user.click(button("Criar meta"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({ kind: "goal", deadline: null });
  });
  it("sizes the reserve from the categories, and refuses it without a base", async () => {
    const store = await quarter();
    const spy = stubFetch(jsonResponse({ goal: { id: "g" } }, 201));
    const user = open(store);
    await user.click(button(/^Ter uma reserva/u));
    await user.click(button("6 meses"));
    await user.click(button("Criar meta"));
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
    await user.click(button("Criar meta"));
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
  it("takes any number of months, up to the limit", async () => {
    const user = open();
    await user.click(button(/^Ter uma reserva/u));
    await user.click(button("Outro número"));
    await enter(user, /^Meses/u, "61");
    await user.click(button("Criar meta"));
    expect(screen.getByText("Use um número de 1 a 60.")).toBeVisible();
  });
  it("sets money aside or takes it back, and refuses what the account does not have", async () => {
    const spy = stubFetch(jsonResponse({ goal: { id: "g" } }));
    const user = start();
    renderUi(
      <GoalContribution
        goal={
          {
            id: "g",
            version: 3,
            name: "Viagem sintética",
            kind: "goal",
          } as never
        }
        progress={{
          reserved: "100.00",
          target: "400.00",
          percent: 25,
          monthlyNeeded: "50.00",
        }}
        account={{ ...accounts[0]!, free: "80.00" }}
        today={now}
      />,
    );
    await user.click(button("Movimentar"));
    const amount = screen.getByLabelText("Quanto?");
    await user.type(amount, "80,01");
    await user.click(button("Reservar"));
    expect(screen.getByText(/^Essa conta tem/u)).toHaveTextContent(/80,00/u);
    // The refused value goes nowhere: the goal stays where it is.
    expect(document.body).not.toHaveTextContent(/Vai a/u);
    expect(spy).not.toHaveBeenCalled();
    await user.click(button("Usar o valor do mês"));
    expect(amount).toHaveValue("50,00");
    expect(document.body).toHaveTextContent(
      /Vai a R\$\s150,00 de R\$\s400,00/u,
    );
    await user.click(screen.getByRole("radio", { name: "Tirar" }));
    await enter(user, "Quanto?", "100,01");
    await user.click(button("Tirar"));
    expect(screen.getByText(/^A meta tem/u)).toHaveTextContent(/100,00/u);
    await enter(user, "Quanto?", "40");
    await user.click(button("Tirar"));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(sentBody(spy)).toMatchObject({ amount: "-40.00", version: 3 });
  });
});

describe("a limit over the last three months", () => {
  const form = (limited: (string | null)[] = []) => (
    <BudgetEditor
      categories={categories.map((item) => ({ ...item, parentId: null }))}
      defaultMonth="2026-12"
      limited={limited}
    />
  );
  it("shows what the category costs and what the limit would do", async () => {
    const store = await quarter();
    const spy = stubFetch(jsonResponse({ budget: { id: "b" } }, 201));
    const user = start();
    renderUi(form([home]), { entityStore: store });
    expect(screen.getByText("Moradia sintética já tem limite.")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Moradia sintética" }),
    ).toBeNull();
    await user.click(button("Criar limite"));
    expect(screen.getByText("Escolha para que é o limite.")).toBeVisible();
    expect(screen.getByText("Informe um limite maior que zero.")).toBeVisible();
    await user.click(button("Alimentação sintética"));
    const limit = screen.getByLabelText("Limite por mês");
    await user.type(limit, "200");
    expect(
      screen.getByText("Um dos três últimos meses passaria deste limite."),
    ).toBeVisible();
    await user.click(button(/^Usar R\$\s210,00/u));
    expect(limit).toHaveValue("210,00");
    await user.click(button("Criar limite"));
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
  it("hides every amount, and says so when there is nothing to compare", async () => {
    const user = start();
    const view = renderUi(form(), {
      entityStore: await quarter(),
      hidden: true,
    });
    await user.click(button("Alimentação sintética"));
    expect(document.body.textContent).not.toMatch(/210,00|330,00/u);
    view.unmount();
    renderUi(form());
    await user.click(screen.getByRole("combobox", { name: /Para quê/u }));
    await user.click(await screen.findByRole("option", { name: /Geral/u }));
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
    await user.type(screen.getByLabelText("Total"), "100,01{Enter}");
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
  it("asks only who shares an expense that is already known", async () => {
    const spy = stubFetch(jsonResponse({ expense: { id: "e" } }, 201));
    const user = start();
    const entryId = "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e";
    renderUi(
      <NewRecordForm
        today={now}
        people={[]}
        entries={[]}
        start={{
          entryId,
          date: "2026-11-02",
          description: "Jantar sintético",
          total: "80.00",
        }}
      />,
    );
    await user.type(
      await screen.findByLabelText("Nome da pessoa 1"),
      "Léo{Enter}",
    );
    await user.click(button("Você"));
    await review();
    await user.click(button("Salvar acerto"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      entryId,
      total: "80.00",
      description: "Jantar sintético",
      date: "2026-11-02",
      paidBy: "__me__",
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
    await user.type(screen.getByLabelText("Valor"), "42{Enter}");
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
    await enter(user, "Valor financiado", "1000,01{Enter}");
    expect(financed).toBeInvalid();
    await enter(user, "Valor financiado", "1000{Enter}");
    await user.type(
      screen.getByLabelText("Quantidade de parcelas"),
      "{Control>}a{/Control}10{Enter}",
    );
    await user.type(
      screen.getByLabelText(/^Valor de cada parcela/u),
      "120{Enter}",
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
    await user.type(screen.getByRole("textbox", { name: /^Saldo/u }), "-10,50");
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

import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ApplicationFailure } from "@/modules/access/application/access";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Cards, type CardsState } from "@/modules/cards/application/cards";
import {
  Balances,
  type BalanceRepository,
} from "@/modules/balances/application/balances";
import {
  toBalanceReference,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import {
  Planning,
  type PlanningRepository,
  type PlanningState,
} from "@/modules/planning/application/planning";
import { MemoryState, memoryRepository } from "./memory-state";

const TODAY = "2026-11-10";
async function setup() {
  const workspace = new SyntheticWorkspace();
  const session = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => `${TODAY}T12:00:00.000Z`,
  });
  const cardState = new MemoryState<CardsState>({
    cards: [],
    charges: [],
    obligations: [],
  });
  const cards = new Cards(
    workspace,
    memoryRepository(cardState, workspace),
    workspace,
    workspace,
    {
      id: randomUUID,
      now: () => "2026-11-10T12:00:00.000Z",
      today: () => TODAY,
    },
  );
  const balanceState = new MemoryState<BalancesState>({ references: [] });
  const balanceRepository: BalanceRepository = {
    list: async () =>
      (await balanceState.read()).references.map(toBalanceReference),
    change: (c, f) => balanceState.change(c, f),
  };
  const balances = new Balances(
    workspace,
    balanceRepository,
    workspace,
    workspace,
    () => `${TODAY}T12:00:00.000Z`,
  );
  const state = new MemoryState<PlanningState>({
    budgets: [],
    goals: [],
    recurrences: [],
    scenarios: [],
    dismissals: [],
    envelopes: [],
  });
  const planning = new Planning(
    workspace,
    memoryRepository(state, workspace),
    workspace,
    workspace,
    cards,
    balances,
    { id: randomUUID, today: () => TODAY, now: () => `${TODAY}T12:00:00.000Z` },
  );
  const account = await accounts.create(session, {
    nickname: "Conta Sintética",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  return {
    workspace,
    session,
    accounts,
    ledger,
    cards,
    balances,
    planning,
    account,
  };
}
const recurrenceInput = (
  accountId: string,
  over: Record<string, unknown> = {},
) => ({
  name: "Aluguel",
  kind: "expense",
  amount: "1000.00",
  amountType: "fixed",
  unit: "month",
  interval: 1,
  startDate: "2026-11-14",
  endDate: null,
  accountId,
  categoryId: null,
  active: true,
  ...over,
});
const entry = (accountId: string, over: Record<string, unknown> = {}) => ({
  kind: "expense",
  amount: "1000.00",
  currency: "BRL",
  accountId,
  destinationAccountId: null,
  date: "2026-11-12",
  destinationDate: null,
  description: "Aluguel sintético",
  payee: "Imobiliária",
  notes: "",
  categoryId: null,
  tagIds: [],
  status: "posted",
  ...over,
});

describe("planning use cases", () => {
  it("serves the five planning pages with their filters and minimal companion records", async () => {
    const { session, planning, account } = await setup();
    await planning.createRecurrence(session, recurrenceInput(account.id));
    await planning.createEnvelope(session, {
      name: "Envelope sintético",
      categoryIds: [],
    });
    const budgets = await planning.budgetsPage(session, { month: "2026-10" });
    expect(budgets.month).toBe("2026-10");
    const envelopes = await planning.envelopesPage(session, {
      month: "2026-10",
    });
    expect(envelopes.month).toBe("2026-10");
    expect(envelopes.items[0]?.envelope).not.toHaveProperty("allocations");
    const goals = await planning.goalsPage(session);
    expect(goals.accounts).toEqual([
      { id: account.id, nickname: account.nickname, archived: false },
    ]);
    const projection = await planning.projectionPage(session, {
      until: "2026-12-10",
    });
    expect(projection.view.projection.until).toBe("2026-12-10");
    expect(projection.scenarios).toEqual({ active: [] });
    const agenda = await planning.agendaPage(session, {
      view: "calendar",
      month: "2026-11",
    });
    expect(agenda.agenda.from).toBe("2026-10-25");
    expect(agenda.agenda.to).toBe("2026-11-30");
    expect(agenda.accounts).toEqual([
      {
        id: account.id,
        nickname: account.nickname,
        currency: "BRL",
        archived: false,
      },
    ]);
    for (const page of [
      () => planning.budgetsPage(undefined),
      () => planning.envelopesPage(undefined),
      () => planning.goalsPage(undefined),
      () => planning.projectionPage(undefined),
      () => planning.agendaPage(undefined),
    ])
      await expect(page()).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("returns only the planning home summary after authorizing the session", async () => {
    const { session, planning, account } = await setup();
    const budget = await planning.createBudget(session, {
      name: "Limite sintético",
      categoryId: null,
      limit: "500.00",
      startMonth: "2026-11",
      carryOver: "reset",
      cardBase: "commitments",
      alertPercent: 80,
    });
    const recurrence = await planning.createRecurrence(
      session,
      recurrenceInput(account.id, { name: "Despesa sintética" }),
    );

    const summary = await planning.summary(session);
    expect(Object.keys(summary)).toEqual([
      "free",
      "projection",
      "goals",
      "budgets",
      "agenda",
    ]);
    expect(summary.goals).toEqual({ totalReserved: "0.00", items: [] });
    expect(summary.budgets).toEqual({
      count: 1,
      alerts: 1,
      items: [
        {
          id: budget.id,
          name: "Limite sintético",
          available: "-500.00",
          cap: "500.00",
          exceeded: "500.00",
          percent: 200,
          state: "over",
          shares: { realized: 0, committed: 100, limit: 50 },
        },
      ],
    });
    expect(summary.agenda[0]).toEqual({
      type: "occurrence",
      refId: recurrence.id,
      date: "2026-11-14",
      effectiveDate: "2026-11-16",
      title: "Despesa sintética",
      amount: "1000.00",
      kind: "expense",
    });
    if (summary.projection)
      expect(Object.keys(summary.projection)).toEqual(["projected", "until"]);
    expect(JSON.stringify(summary)).not.toContain('"accountId"');
    expect(JSON.stringify(summary)).not.toContain('"candidates"');
    await expect(planning.summary(undefined)).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("keeps the planning summary inside the authorized tenant", async () => {
    const { workspace, session, account, cards, balances } = await setup();
    const otherSession = workspace.start().token;
    const states = new Map<string, MemoryState<PlanningState>>();
    const stateFor = (tenantId: string) => {
      let state = states.get(tenantId);
      if (!state) {
        state = new MemoryState<PlanningState>({
          budgets: [],
          goals: [],
          recurrences: [],
          scenarios: [],
          dismissals: [],
          envelopes: [],
        });
        states.set(tenantId, state);
      }
      return state;
    };
    const repository: PlanningRepository = {
      read: (context) => stateFor(context.tenantId).read(),
      change: (context, change) =>
        stateFor(context.tenantId).change(context, change),
      changeWithLedger: (context, ledgerContext, change) =>
        memoryRepository(
          stateFor(context.tenantId),
          workspace,
        ).changeWithLedger(context, ledgerContext, change),
    };
    const planning = new Planning(
      workspace,
      repository,
      workspace,
      workspace,
      cards,
      balances,
      {
        id: randomUUID,
        today: () => TODAY,
        now: () => `${TODAY}T12:00:00.000Z`,
      },
    );
    await planning.createBudget(session, {
      name: "Orçamento somente A",
      categoryId: null,
      limit: "500.00",
      startMonth: "2026-11",
      carryOver: "reset",
      cardBase: "commitments",
      alertPercent: 80,
    });
    await planning.createRecurrence(
      session,
      recurrenceInput(account.id, { name: "Recorrência somente A" }),
    );

    const a = await planning.summary(session);
    const b = await planning.summary(otherSession);
    expect(a.budgets.items[0]?.name).toBe("Orçamento somente A");
    expect(a.agenda[0]?.title).toBe("Recorrência somente A");
    expect(b.budgets).toEqual({ count: 0, alerts: 0, items: [] });
    expect(b.agenda).toEqual([]);
    expect(b.goals).toEqual({ totalReserved: "0.00", items: [] });
    expect(
      (await planning.agendaPage(session)).accounts.some(
        (item) => item.id === account.id,
      ),
    ).toBe(true);
    expect((await planning.agendaPage(otherSession)).recurrences).toEqual([]);
    expect((await planning.goalsPage(otherSession)).accounts).toEqual([]);
  });

  it("propagates authorization loss during the projection instead of caching a partial summary", async () => {
    const { planning, session, balances } = await setup();
    // The balances feed the projection; losing access there must not become an empty summary.
    vi.spyOn(balances, "summaries").mockRejectedValueOnce(
      new ApplicationFailure("forbidden"),
    );
    await expect(planning.summary(session)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("manages a recurrence series: skip, override, link once, change the future, reactivate", async () => {
    const { session, planning, ledger, account } = await setup();
    const rec = await planning.createRecurrence(
      session,
      recurrenceInput(account.id),
    );
    const skipped = await planning.changeRecurrence(session, rec.id, {
      action: "skip",
      version: rec.version,
      date: "2026-12-14",
    });
    await expect(
      planning.changeRecurrence(session, rec.id, {
        action: "skip",
        version: skipped.version,
        date: "2026-12-15",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    const overridden = await planning.changeRecurrence(session, rec.id, {
      action: "override",
      version: skipped.version,
      date: "2027-01-14",
      amount: "1100.00",
    });
    const agenda = await planning.agenda(session, {
      from: "2026-11-01",
      to: "2027-01-31",
    });
    const own = agenda.items.filter((i) => i.type === "occurrence");
    expect(own.map((i) => [i.date, i.amount])).toEqual([
      ["2026-11-14", "1000.00"],
      ["2027-01-14", "1100.00"],
    ]);
    // 14/11/2026 is a Saturday: scheduled then, debited on Monday the 16th.
    expect(own[0]).toMatchObject({
      effectiveDate: "2026-11-16",
      onBusinessDay: false,
    });
    // Linking a payment turns the expected item into a single realized one.
    const payment = await ledger.create(session, {
      requestId: randomUUID(),
      details: entry(account.id),
    });
    const linked = await planning.changeRecurrence(session, rec.id, {
      action: "link",
      version: overridden.version,
      date: "2026-11-14",
      entryId: payment.id,
    });
    const after = await planning.agenda(session, {
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(
      after.items.filter((i) => i.type === "occurrence").map((i) => i.status),
    ).toEqual(["realized"]);
    // The same payment cannot realize a second obligation.
    const second = await planning.createRecurrence(
      session,
      recurrenceInput(account.id, { name: "Outro", startDate: "2026-11-15" }),
    );
    await expect(
      planning.changeRecurrence(session, second.id, {
        action: "link",
        version: second.version,
        date: "2026-11-15",
        entryId: payment.id,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    // Changing the future keeps the past of the old series.
    const future = await planning.changeRecurrence(session, rec.id, {
      action: "changeFuture",
      version: linked.version,
      from: "2027-01-14",
      details: recurrenceInput(account.id, { amount: "1300.00" }),
    });
    expect(future.startDate).toBe("2027-01-14");
    const old = await planning.getRecurrence(session, rec.id);
    expect(old.endDate).toBe("2027-01-13");
    const ended = await planning.changeRecurrence(session, rec.id, {
      action: "setActive",
      version: old.version,
      active: false,
    });
    expect(ended.active).toBe(false);
    await expect(
      planning.changeRecurrence(session, rec.id, {
        action: "setActive",
        version: old.version,
        active: true,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
  it("suggests recurrences from history and stops suggesting after a dismissal", async () => {
    const { session, planning, ledger, account } = await setup();
    for (const date of ["2026-08-05", "2026-09-05", "2026-10-05"])
      await ledger.create(session, {
        requestId: randomUUID(),
        details: entry(account.id, {
          amount: "39.90",
          date,
          description: "Assinatura",
          payee: "Streaming Inventado",
        }),
      });
    const [suggestion] = await planning.suggestions(session);
    expect(suggestion).toMatchObject({
      name: "Streaming Inventado",
      amount: "39.90",
      dayOfMonth: 5,
    });
    await planning.dismissSuggestion(session, {
      key: suggestion!.key,
      signature: suggestion!.signature,
    });
    expect(await planning.suggestions(session)).toEqual([]);
  });
  it("computes budget months from ledger, pending items and recurrences", async () => {
    const { session, planning, ledger, account } = await setup();
    const food = await ledger.saveLabel(session, {
      name: "Alimentação",
      type: "category",
      parentId: null,
    });
    const groceries = await ledger.saveLabel(session, {
      name: "Mercado",
      type: "category",
      parentId: food.id,
    });
    await planning.createBudget(session, {
      name: "Alimentação",
      categoryId: food.id,
      limit: "1000.00",
      startMonth: "2026-11",
      carryOver: "reset",
      cardBase: "commitments",
      alertPercent: 80,
    });
    await ledger.create(session, {
      requestId: randomUUID(),
      details: entry(account.id, {
        amount: "250.00",
        date: "2026-11-03",
        categoryId: groceries.id,
      }),
    });
    await ledger.create(session, {
      requestId: randomUUID(),
      details: entry(account.id, {
        amount: "100.00",
        date: "2026-11-20",
        categoryId: food.id,
        status: "pending",
      }),
    });
    await planning.createRecurrence(
      session,
      recurrenceInput(account.id, {
        name: "Cesta",
        amount: "50.00",
        startDate: "2026-11-25",
        categoryId: food.id,
      }),
    );
    const { items } = await planning.budgets(session, { month: "2026-11" });
    expect(items[0]!.result).toMatchObject({
      realized: "250.00",
      committed: "150.00",
      available: "600.00",
      state: "ok",
    });
    await expect(
      planning.createBudget(session, {
        name: "x",
        categoryId: randomUUID(),
        limit: "1.00",
        startMonth: "2026-11",
        carryOver: "reset",
        cardBase: "commitments",
        alertPercent: 80,
      }),
    ).rejects.toMatchObject({ code: "notFound" });
  });
  it("tracks goal contributions idempotently, over-allocation and releasing a reserve", async () => {
    const { session, planning, balances, account } = await setup();
    const goal = await planning.createGoal(session, {
      kind: "goal",
      name: "Viagem",
      target: "1200.00",
      deadline: "2027-05-10",
      priority: 1,
      accountId: account.id,
      categoryId: null,
      emergencyMonths: null,
      essentialCategoryIds: [],
      essentialMonthly: null,
    });
    const requestId = randomUUID();
    const body = {
      action: "contribute",
      version: goal.version,
      requestId,
      date: TODAY,
      amount: "500.00",
      note: "",
    };
    const first = await planning.changeGoal(session, goal.id, body);
    expect(first.contributions).toHaveLength(1);
    expect(
      (await planning.changeGoal(session, goal.id, body)).contributions,
    ).toHaveLength(1);
    await expect(
      planning.changeGoal(session, goal.id, {
        ...body,
        requestId: randomUUID(),
        version: first.version,
        amount: "-600.00",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    let view = await planning.goals(session);
    expect(view.allocations[0]).toMatchObject({
      reserved: "500.00",
      balance: null,
      status: "unknown",
    });
    await balances.setReference(session, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "300.00",
      note: "",
    });
    view = await planning.goals(session);
    expect(view.allocations[0]).toMatchObject({
      status: "over",
      balance: "300.00",
    });
    expect(view.items[0]!.progress).toMatchObject({
      remaining: "700.00",
      percent: 41,
    });
    const done = await planning.changeGoal(session, goal.id, {
      action: "setStatus",
      version: first.version,
      status: "completed",
    });
    expect((await planning.goals(session)).totalReserved).toBe("0.00");
    expect(done.status).toBe("completed");
    await expect(
      planning.createGoal(session, {
        kind: "emergency",
        name: "x",
        target: null,
        deadline: null,
        priority: 1,
        accountId: null,
        categoryId: null,
        emergencyMonths: 6,
        essentialCategoryIds: [],
        essentialMonthly: null,
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("projects spendable money to the next income and limits it without a reference", async () => {
    const { session, planning, balances, cards, account, ledger } =
      await setup();
    await planning.createRecurrence(
      session,
      recurrenceInput(account.id, {
        name: "Salário",
        kind: "income",
        amount: "3000.00",
        startDate: "2026-11-25",
      }),
    );
    await planning.createRecurrence(
      session,
      recurrenceInput(account.id, {
        amount: "800.00",
        startDate: "2026-11-18",
      }),
    );
    const limited = await planning.projection(session, {});
    expect(limited.nextIncome).toBe("2026-11-25");
    expect(limited.projection.consolidated.projected).toBeNull();
    expect(limited.projection.limitations).toContain("noReference");
    await balances.setReference(session, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "1500.00",
      note: "",
    });
    const card = await cards.create(session, {
      nickname: "Cartão",
      institutionId: null,
      last4: null,
      product: "",
      closingDay: 5,
      dueDay: 20,
      creditLimit: null,
      payAccountId: account.id,
      currency: "BRL",
    });
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: "2026-11-02",
        description: "Compra",
        merchant: "",
        amount: "300.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: "2026-11",
        categoryId: null,
        refundOf: null,
      },
    });
    await ledger.create(session, {
      requestId: randomUUID(),
      details: entry(account.id, {
        amount: "20.00",
        status: "pending",
        date: "2026-11-12",
      }),
    });
    const result = await planning.projection(session, {});
    // 1500 balance + salary 3000 - rent 800 - invoice 300 (due 20/11) - pending 20.
    expect(result.projection.consolidated).toMatchObject({
      projected: "3380.00",
      deficit: false,
      invoices: "300.00",
      pending: "-20.00",
    });
    const sooner = await planning.projection(session, {
      until: "2026-11-19",
      deductReservations: "false",
    });
    expect(sooner.projection.consolidated.projected).toBe("680.00");
    await expect(
      planning.projection(session, { until: "2024-01-01" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("runs and saves scenarios without creating movements", async () => {
    const { session, planning, balances, ledger, account } = await setup();
    await planning.createRecurrence(
      session,
      recurrenceInput(account.id, {
        name: "Salário",
        kind: "income",
        amount: "3000.00",
        startDate: "2026-11-25",
      }),
    );
    await balances.setReference(session, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "1000.00",
      note: "",
    });
    const scenario = await planning.createScenario(session, {
      name: "TV parcelada",
      horizon: 3,
      adjustments: [
        {
          type: "purchase",
          name: "TV",
          amount: "900.00",
          installments: 3,
          startMonth: "2026-11",
        },
      ],
    });
    const run = await planning.runScenario(session, { id: scenario.id });
    expect(run.baseline.map((p) => p.balance)).toEqual([
      "4000.00",
      "7000.00",
      "10000.00",
    ]);
    expect(run.scenario.map((p) => p.balance)).toEqual([
      "3700.00",
      "6400.00",
      "9100.00",
    ]);
    expect(run.comparison.endBalanceDifference).toBe("-900.00");
    expect(run.premises.startBalanceKnown).toBe(true);
    // A draft runs without being saved; invalid drafts are refused.
    const draft = await planning.runScenario(session, {
      draft: { name: "x", horizon: 3, adjustments: [] },
    });
    expect(draft.comparison.totalNetDifference).toBe("0.00");
    await expect(
      planning.runScenario(session, {
        draft: { name: "", horizon: 1, adjustments: [] },
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await ledger.query(session, {})).entries).toHaveLength(0);
    expect((await planning.scenarios(session)).active).toHaveLength(1);
  });
});

import {
  ApplicationFailure,
  isApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type {
  Ledger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { Money } from "@/modules/transactions/domain/ledger";
import { addDays, daysBetween, daysInMonthOf } from "../domain/calendar";
import { type Adjustment } from "../domain/projection";
import { seriesDates } from "../domain/recurrence";
import {
  agendaView,
  budgetsPageView,
  envelopesPageView,
  goalsPageView,
  planningSummary,
  budgetsView,
  envelopesView,
  goalsView,
  liveState,
  projectionView,
  recurrenceInsightsView,
  recurrencesView,
  scenarioRun,
  scenariosView,
  suggestionsView,
} from "../read-models/planning";
export type { AgendaItem } from "../read-models/planning";
import {
  changeBudget,
  changeEnvelope,
  changeGoal,
  changeRecurrence,
  changeScenario,
  createBudget,
  createEnvelope,
  createGoal,
  createRecurrence,
  createScenario,
  dismissSuggestion,
  linkPaidOccurrence,
} from "../commands/planning";
import {
  budgetChangeSchema,
  budgetDetailsSchema,
  envelopeAllocationSchema,
  envelopeSchema,
  payOccurrenceSchema,
  dismissSchema,
  goalActionSchema,
  goalDetailsSchema,
  monthQuerySchema,
  projectionQuerySchema,
  rangeSchema,
  recurrenceActionSchema,
  recurrenceDetailsSchema,
  scenarioChangeSchema,
  scenarioDetailsSchema,
} from "../contracts/validation";

import type { PlanningState } from "../domain/state";
export type { Dismissal, PlanningState, Scenario } from "../domain/state";

export interface PlanningRepository {
  read(context: AccessContext): Promise<PlanningState>;
  change<T>(
    context: AccessContext,
    change: (state: PlanningState) => T,
  ): Promise<T>;
}
export interface PlanningRuntime {
  id(): string;
  today(): string;
}

export class Planning {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: PlanningRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly accounts: AccountRepository,
    private readonly cards: Cards,
    private readonly balances: Balances,
    private readonly runtime: PlanningRuntime,
    /** Creates the movement when an occurrence is marked as paid. */
    private readonly ledgerService?: Pick<Ledger, "create">,
  ) {}
  /** New ids for the shared commands. */
  private context() {
    return { newId: () => this.runtime.id() };
  }

  /** Only the values and rows shown on the planning home; detail remains in each area. */
  async summary(session: string | undefined) {
    await this.access.authorize(session, "planning:read");
    const [budgets, agenda, goals] = await Promise.all([
      this.budgets(session),
      this.agenda(session, {}),
      this.goals(session),
    ]);
    let projection: Awaited<ReturnType<Planning["projection"]>> | undefined;
    try {
      projection = await this.projection(session, {});
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
    }
    return planningSummary({ projection, goals, budgets, agenda });
  }

  /** The limits screen needs category names and editable budgets, not full label records. */
  async budgetsPage(session: string | undefined, input: unknown = {}) {
    await this.access.authorize(session, "planning:read");
    let view;
    try {
      view = await this.budgets(session, input);
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
      view = await this.budgets(session);
    }
    return budgetsPageView(view);
  }

  async envelopesPage(session: string | undefined, input: unknown = {}) {
    await this.access.authorize(session, "planning:read");
    let view;
    try {
      view = await this.envelopes(session, input);
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
      view = await this.envelopes(session);
    }
    return envelopesPageView(view);
  }

  async goalsPage(session: string | undefined) {
    await this.access.authorize(session, "planning:read");
    const view = await this.goals(session);
    const context = await this.access.authorize(session, "accounts:read");
    const accounts = (await this.accounts.list(context)).map(
      ({ id, nickname, archived }) => ({ id, nickname, archived }),
    );
    const ledger = await this.ledgerState(session);
    return goalsPageView(view, accounts, ledger);
  }

  async projectionPage(session: string | undefined, input: unknown = {}) {
    await this.access.authorize(session, "planning:read");
    let view;
    try {
      view = await this.projection(session, input);
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
      view = await this.projection(session);
    }
    const scenarios = await this.scenarios(session);
    const ledger = await this.ledgerState(session);
    const categories = ledger.labels
      .filter((label) => label.type === "category")
      .map(({ id, name }) => ({ id, name }));
    return { view, scenarios: { active: scenarios.active }, categories };
  }

  async agendaPage(
    session: string | undefined,
    input: { view?: string; month?: string; from?: string; to?: string } = {},
  ) {
    await this.access.authorize(session, "planning:read");
    const today = this.runtime.today();
    const month =
      typeof input.month === "string" &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)
        ? input.month
        : today.slice(0, 7);
    const calendar = input.view === "calendar";
    const first = `${month}-01`;
    const last = `${month}-${String(daysInMonthOf(Number(month.slice(0, 4)), Number(month.slice(5, 7)))).padStart(2, "0")}`;
    const query = calendar
      ? { from: addDays(first, -7), to: last }
      : Object.fromEntries(
          Object.entries({ from: input.from, to: input.to }).filter(
            ([, value]) => typeof value === "string" && value,
          ),
        );
    let agenda;
    try {
      agenda = await this.agenda(session, query);
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
      agenda = await this.agenda(session);
    }
    const recurrences = (await this.recurrences(session)).map(
      ({ recurrence, next }) => {
        const shown = {
          id: recurrence.id,
          version: recurrence.version,
          name: recurrence.name,
          kind: recurrence.kind,
          amount: recurrence.amount,
          amountType: recurrence.amountType,
          unit: recurrence.unit,
          interval: recurrence.interval,
          startDate: recurrence.startDate,
          endDate: recurrence.endDate,
          accountId: recurrence.accountId,
          categoryId: recurrence.categoryId,
          active: recurrence.active,
        };
        return { recurrence: shown, next };
      },
    );
    const suggestions = await this.suggestions(session);
    const insights = await this.recurrenceInsights(session);
    const context = await this.access.authorize(session, "accounts:read");
    const accounts = (await this.accounts.list(context)).map(
      ({ id, nickname, currency, archived }) => ({
        id,
        nickname,
        currency,
        archived,
      }),
    );
    const ledger = await this.ledgerState(session);
    const categories = ledger.labels
      .filter((label) => label.type === "category")
      .map(({ id, name }) => ({ id, name }));
    return {
      today,
      agenda,
      recurrences,
      suggestions,
      insights,
      accounts,
      categories,
    };
  }

  // ---- shared reads ----
  private async state(session: string | undefined) {
    const context = await this.access.authorize(session, "planning:read");
    return this.repository.read(context);
  }
  private async ledgerState(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return this.ledgerRepository.readLedger(context);
  }
  /** A removed movement no longer realizes its occurrence: it returns to expected. */
  private async liveState(session: string | undefined) {
    const state = await this.state(session);
    const { entries } = await this.ledgerState(session);
    return liveState(state, entries);
  }
  private async checkReferences(
    session: string | undefined,
    refs: { accountIds?: (string | null)[]; categoryIds?: (string | null)[] },
  ) {
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    for (const id of refs.accountIds ?? [])
      if (id && !(await this.accounts.find(accountContext, id)))
        throw new ApplicationFailure("notFound");
    const ids = (refs.categoryIds ?? []).filter(Boolean) as string[];
    if (ids.length) {
      const { labels } = await this.ledgerState(session);
      for (const id of ids)
        if (!labels.some((l) => l.id === id && l.type === "category"))
          throw new ApplicationFailure("notFound");
    }
  }

  // ---- budgets ----
  async budgets(session: string | undefined, input: unknown = {}) {
    const parsed = monthQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const state = await this.state(session);
    const ledger = await this.ledgerState(session);
    const { charges } = await this.cards.allInvoices(session);
    return budgetsView(
      { state, ledger, charges, today: this.runtime.today() },
      parsed.data,
    );
  }
  async createBudget(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = budgetDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.checkReferences(session, {
      categoryIds: [parsed.data.categoryId],
    });
    return this.repository.change(context, (state) =>
      createBudget(state, parsed.data, this.context()),
    );
  }
  async changeBudget(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = budgetChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.checkReferences(session, {
        categoryIds: [change.details.categoryId],
      });
    return this.repository.change(context, (state) =>
      changeBudget(state, { id, change }),
    );
  }

  // ---- recurrences, agenda and suggestions ----
  async recurrences(session: string | undefined) {
    return recurrencesView(await this.state(session), this.runtime.today());
  }
  async getRecurrence(session: string | undefined, id: string) {
    const found = (await this.state(session)).recurrences.find(
      (r) => r.id === id,
    );
    if (!found) throw new ApplicationFailure("notFound");
    return found;
  }
  async createRecurrence(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = recurrenceDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.checkReferences(session, {
      accountIds: [parsed.data.accountId],
      categoryIds: [parsed.data.categoryId],
    });
    return this.repository.change(context, (state) =>
      createRecurrence(state, parsed.data, this.context()),
    );
  }
  async changeRecurrence(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = recurrenceActionSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit" || change.action === "changeFuture")
      await this.checkReferences(session, {
        accountIds: [change.details.accountId],
        categoryIds: [change.details.categoryId],
      });
    let entry: { status: string; kind: string; accountId: string } | undefined;
    if (change.action === "link") {
      const ledger = await this.ledgerState(session);
      const found = ledger.entries.find((e) => e.id === change.entryId);
      if (!found) throw new ApplicationFailure("notFound");
      entry = found;
    }
    return this.repository.change(context, (state) =>
      changeRecurrence(state, { id, change, entry }, this.context()),
    );
  }
  async suggestions(session: string | undefined) {
    const state = await this.state(session);
    return suggestionsView(state, await this.ledgerState(session));
  }
  async dismissSuggestion(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = dismissSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      dismissSuggestion(state, parsed.data, this.context()),
    );
  }
  /** Calendar of expected income and bills, card closings/dues and goal deadlines. */
  async agenda(session: string | undefined, input: unknown = {}) {
    const parsed = rangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const today = this.runtime.today();
    const from = parsed.data.from ?? today;
    const to = parsed.data.to ?? addDays(from, 60);
    if (daysBetween(from, to) > 366) throw new ApplicationFailure("invalid");
    const live = await this.liveState(session);
    const ledger = await this.ledgerState(session);
    const { cards } = await this.cards.allInvoices(session);
    return agendaView({ live, ledger, cards, today }, parsed.data);
  }

  // ---- goals ----
  async goals(session: string | undefined) {
    const state = await this.state(session);
    const ledger = await this.ledgerState(session);
    const summaries = await this.balances.summaries(session);
    return goalsView({ state, ledger, summaries, today: this.runtime.today() });
  }
  async createGoal(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = goalDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.checkReferences(session, {
      accountIds: [parsed.data.accountId],
      categoryIds: [
        parsed.data.categoryId,
        ...parsed.data.essentialCategoryIds,
      ],
    });
    return this.repository.change(context, (state) =>
      createGoal(state, parsed.data, this.context()),
    );
  }
  async changeGoal(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = goalActionSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.checkReferences(session, {
        accountIds: [change.details.accountId],
        categoryIds: [
          change.details.categoryId,
          ...change.details.essentialCategoryIds,
        ],
      });
    return this.repository.change(context, (state) =>
      changeGoal(state, { id, change }),
    );
  }

  // ---- projection and scenarios ----
  private async projectionBase(session: string | undefined) {
    const live = await this.liveState(session);
    const today = this.runtime.today();
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = await this.accounts.list(accountContext);
    const summaries = await this.balances.summaries(session);
    const ledger = await this.ledgerState(session);
    const { cards } = await this.cards.allInvoices(session);
    return { live, today, accounts, summaries, ledger, cards };
  }
  async projection(session: string | undefined, input: unknown = {}) {
    const parsed = projectionQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return projectionView(await this.projectionBase(session), parsed.data);
  }
  async scenarios(session: string | undefined) {
    return scenariosView(await this.state(session));
  }
  async createScenario(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = scenarioDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.checkReferences(session, {
      categoryIds: parsed.data.adjustments.flatMap((a) =>
        a.type === "category-cut" ? [a.categoryId] : [],
      ),
    });
    return this.repository.change(context, (state) =>
      createScenario(state, parsed.data, this.context()),
    );
  }
  async changeScenario(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = scenarioChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) =>
      changeScenario(state, { id, change }),
    );
  }
  /** Runs a saved scenario or an unsaved draft. Never writes a movement. */
  async runScenario(
    session: string | undefined,
    source: { id: string } | { draft: unknown },
  ) {
    const base = await this.projectionBase(session);
    let scenario: { name: string; horizon: number; adjustments: Adjustment[] };
    if ("id" in source) {
      const found = base.live.scenarios.find((s) => s.id === source.id);
      if (!found) throw new ApplicationFailure("notFound");
      scenario = found;
    } else {
      const parsed = scenarioDetailsSchema.safeParse(source.draft);
      if (!parsed.success) throw new ApplicationFailure("invalid");
      scenario = parsed.data;
    }
    return scenarioRun(base, scenario);
  }

  // ---- marking an occurrence as paid ----
  /**
   * Creates the movement and links it in one step. The request id makes a retry safe: the ledger
   * returns the same entry and the occurrence is linked once.
   */
  async payOccurrence(session: string | undefined, id: string, input: unknown) {
    if (!this.ledgerService) throw new ApplicationFailure("serviceUnavailable");
    const parsed = payOccurrenceSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    const state = await this.liveState(session);
    const recurrence = state.recurrences.find((item) => item.id === id);
    if (!recurrence) throw new ApplicationFailure("notFound");
    if (seriesDates(recurrence, body.date, body.date).length !== 1)
      throw new ApplicationFailure("invalid");
    const linked = recurrence.links.find((link) => link.date === body.date);
    if (linked) throw new ApplicationFailure("conflict");
    const exception = recurrence.exceptions.find((e) => e.date === body.date);
    const amount =
      body.amount ??
      (exception?.action === "override" ? exception.amount : recurrence.amount);
    const accountId = body.accountId ?? recurrence.accountId;
    const account = await this.accounts.find(
      await this.access.authorize(session, "accounts:read"),
      accountId,
    );
    if (!account) throw new ApplicationFailure("notFound");
    const entry = await this.ledgerService.create(session, {
      requestId: body.requestId,
      details: {
        kind: recurrence.kind,
        amount: new Money(amount).toFixed(2),
        currency: account.currency,
        accountId,
        destinationAccountId: null,
        date: body.paidOn ?? body.date,
        destinationDate: null,
        description: recurrence.name,
        payee: "",
        notes: "",
        categoryId: recurrence.categoryId,
        tagIds: [],
        status: "posted",
      },
    });
    const context = await this.access.authorize(session, "planning:write");
    await this.repository.change(context, (draft) =>
      linkPaidOccurrence(draft, { id, date: body.date, entryId: entry.id }),
    );
    return entry;
  }

  // ---- subscriptions ----
  /** Hypotheses for review; nothing is concluded about whether a service is used. */
  async recurrenceInsights(session: string | undefined) {
    const live = await this.liveState(session);
    return recurrenceInsightsView(live, await this.ledgerState(session));
  }

  // ---- envelopes ----
  async envelopes(session: string | undefined, input: unknown = {}) {
    const parsed = monthQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const state = await this.state(session);
    const ledger = await this.ledgerState(session);
    return envelopesView(
      { state, ledger, today: this.runtime.today() },
      parsed.data,
    );
  }
  async createEnvelope(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = envelopeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) =>
      createEnvelope(state, parsed.data, this.context()),
    );
  }
  async changeEnvelope(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = envelopeAllocationSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) =>
      changeEnvelope(state, { id, change }),
    );
  }
}

import {
  ApplicationFailure,
  isApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import { addMonths } from "@/modules/cards/domain/card";
import { toPresentation, type FxRate } from "@/modules/currencies/domain/fx";
import type {
  Ledger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import {
  Money,
  entryParts,
  legs,
  type EntryDetails,
} from "@/modules/transactions/domain/ledger";
import {
  addDays,
  daysBetween,
  daysInMonthOf,
  isBusinessDay,
  nextBusinessDay,
} from "../domain/calendar";
import {
  budgetMonth,
  envelopeMonth,
  toAssign,
  type Budget,
  type BudgetFacts,
  type Envelope,
} from "../domain/budget";
import {
  allocations,
  essentialMonthly,
  goalProgress,
  reserved,
  type Goal,
} from "../domain/goal";
import {
  cashSeries,
  compareSeries,
  projectCash,
  type Adjustment,
  type DueInvoice,
  type PendingMovement,
} from "../domain/projection";
import {
  linkCandidates,
  occurrences as occurrencesOf,
  recurrenceSignals,
  seriesDates,
  similarRecurrences,
  suggestRecurrences,
  type HistoryEntry,
  type Occurrence,
  type Recurrence,
} from "../domain/recurrence";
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

export interface Scenario {
  id: string;
  version: number;
  name: string;
  horizon: number;
  adjustments: Adjustment[];
  archived: boolean;
}
export interface Dismissal {
  id: string;
  version: number;
  key: string;
  signature: string;
}
export interface PlanningState {
  budgets: Budget[];
  goals: Goal[];
  recurrences: Recurrence[];
  scenarios: Scenario[];
  dismissals: Dismissal[];
  envelopes: Envelope[];
}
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
export interface AgendaItem {
  type: "occurrence" | "invoice-due" | "invoice-closing" | "goal-deadline";
  date: string;
  effectiveDate: string;
  onBusinessDay: boolean;
  title: string;
  amount: string | null;
  kind: "income" | "expense" | null;
  status: string;
  refId: string;
  occurrence?: Occurrence;
  candidates?: {
    id: string;
    date: string;
    amount: string;
    description: string;
  }[];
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
    return {
      projection: projection
        ? {
            projected: projection.projection.consolidated.projected,
            until: projection.projection.until,
          }
        : null,
      goals: {
        totalReserved: goals.totalReserved,
        count: goals.items.length,
      },
      budgets: {
        count: budgets.items.length,
        alerts: budgets.items.filter((item) => item.result.state !== "ok")
          .length,
        items: budgets.items.slice(0, 5).map(({ budget, result }) => ({
          id: budget.id,
          name: budget.name,
          available: result.available,
          state: result.state,
        })),
      },
      agenda: agenda.items.slice(0, 5).map((item) => ({
        type: item.type,
        refId: item.refId,
        date: item.date,
        effectiveDate: item.effectiveDate,
        title: item.title,
        amount: item.amount,
        kind: item.kind,
      })),
    };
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
    return {
      ...view,
      categories: view.categories.map(({ id, name }) => ({ id, name })),
      archived: view.archived.map(({ id, version, name }) => ({
        id,
        version,
        name,
      })),
    };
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
    return {
      ...view,
      categories: view.categories.map(({ id, name }) => ({ id, name })),
      items: view.items.map(({ envelope, result }) => ({
        envelope: {
          id: envelope.id,
          version: envelope.version,
          name: envelope.name,
          categoryIds: envelope.categoryIds,
        },
        result,
      })),
      archived: view.archived.map(({ id, version, name }) => ({
        id,
        version,
        name,
      })),
    };
  }

  async goalsPage(session: string | undefined) {
    await this.access.authorize(session, "planning:read");
    const view = await this.goals(session);
    const context = await this.access.authorize(session, "accounts:read");
    const accounts = (await this.accounts.list(context)).map(
      ({ id, nickname, archived }) => ({ id, nickname, archived }),
    );
    const { ledger } = await this.history(session);
    const categories = ledger.labels
      .filter((label) => label.type === "category")
      .map(({ id, name }) => ({ id, name }));
    const withoutContributions = (goal: Goal) => ({
      id: goal.id,
      version: goal.version,
      status: goal.status,
      kind: goal.kind,
      name: goal.name,
      target: goal.target,
      deadline: goal.deadline,
      priority: goal.priority,
      accountId: goal.accountId,
      categoryId: goal.categoryId,
      emergencyMonths: goal.emergencyMonths,
      essentialCategoryIds: goal.essentialCategoryIds,
      essentialMonthly: goal.essentialMonthly,
    });
    return {
      view: {
        today: view.today,
        items: view.items.map(({ goal, progress }) => ({
          goal: withoutContributions(goal),
          progress,
        })),
        archived: view.archived.map(withoutContributions),
        allocations: view.allocations,
      },
      accounts,
      categories,
    };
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
    const { ledger } = await this.history(session);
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
    const { ledger } = await this.history(session);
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
  /** A divided entry counts once per part, each in its own category. */
  private budgetEntries(
    entries: readonly EntryDetails[],
    rates: readonly FxRate[] = [],
  ) {
    return entries.flatMap((e) =>
      entryParts(e).flatMap((part) => {
        // Budgets are in BRL: a foreign part without a known rate cannot enter a total.
        const amount = toPresentation(
          part.amount,
          e.currency,
          e.date,
          rates,
        ).value;
        return amount === null
          ? []
          : [
              {
                date: e.date,
                amount,
                kind: e.kind,
                status: e.status,
                categoryId: part.categoryId,
                cardPayment: e.cardPayment,
              },
            ];
      }),
    );
  }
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
    const ids = new Set(entries.map((entry) => entry.id));
    for (const recurrence of state.recurrences)
      recurrence.links = recurrence.links.filter((link) =>
        ids.has(link.entryId),
      );
    return state;
  }
  private async history(session: string | undefined) {
    const ledger = await this.ledgerState(session);
    const entries: HistoryEntry[] = ledger.entries.flatMap((entry) =>
      entry.kind === "income" ||
      entry.kind === "expense" ||
      entry.kind === "transfer"
        ? [
            {
              id: entry.id,
              kind: entry.kind,
              status: entry.status,
              date: entry.date,
              amount: entry.amount,
              accountId: entry.accountId,
              description: entry.description,
              payee: entry.payee,
              cardPayment: entry.cardPayment,
            },
          ]
        : [],
    );
    return { ledger, entries };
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
  private allOccurrences(state: PlanningState, from: string, to: string) {
    return state.recurrences.flatMap((rec) => occurrencesOf(rec, from, to));
  }

  // ---- budgets ----
  async budgets(session: string | undefined, input: unknown = {}) {
    const parsed = monthQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const month = parsed.data.month ?? this.runtime.today().slice(0, 7);
    const state = await this.state(session);
    const { ledger } = await this.history(session);
    const { charges } = await this.cards.allInvoices(session);
    const facts: BudgetFacts = {
      entries: this.budgetEntries(ledger.entries, ledger.rates),
      charges,
      occurrences: this.allOccurrences(state, `${month}-01`, `${month}-31`),
      parents: new Map(
        ledger.labels
          .filter((l) => l.type === "category")
          .map((l) => [l.id, l.parentId]),
      ),
      today: this.runtime.today(),
    };
    // Carry-over needs earlier months' recurrences only as realized history, already in the ledger.
    return {
      month,
      categories: ledger.labels.filter((l) => l.type === "category"),
      items: state.budgets
        .filter((b) => !b.archived)
        .map((budget) => ({
          budget,
          result: budgetMonth(budget, month, facts),
        })),
      archived: state.budgets.filter((b) => b.archived),
    };
  }
  async createBudget(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = budgetDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.checkReferences(session, {
      categoryIds: [parsed.data.categoryId],
    });
    return this.repository.change(context, (state) => {
      if (state.budgets.length >= 200) throw new ApplicationFailure("capacity");
      const budget: Budget = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        archived: false,
      };
      state.budgets.push(budget);
      return budget;
    });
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
    return this.repository.change(context, (state) => {
      const budget = state.budgets.find((item) => item.id === id);
      if (!budget) throw new ApplicationFailure("notFound");
      if (budget.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") Object.assign(budget, change.details);
      else budget.archived = change.archived;
      return budget;
    });
  }

  // ---- recurrences, agenda and suggestions ----
  async recurrences(session: string | undefined) {
    const state = await this.state(session);
    const today = this.runtime.today();
    return state.recurrences.map((recurrence) => ({
      recurrence,
      next:
        occurrencesOf(recurrence, today, addDays(today, 800)).find(
          (o) => o.status === "expected",
        ) ?? null,
    }));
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
    return this.repository.change(context, (state) => {
      if (state.recurrences.length >= 300)
        throw new ApplicationFailure("capacity");
      const recurrence: Recurrence = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        exceptions: [],
        links: [],
      };
      state.recurrences.push(recurrence);
      return recurrence;
    });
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
      const { ledger } = await this.history(session);
      const found = ledger.entries.find((e) => e.id === change.entryId);
      if (!found) throw new ApplicationFailure("notFound");
      entry = found;
    }
    return this.repository.change(context, (state) => {
      const recurrence = state.recurrences.find((item) => item.id === id);
      if (!recurrence) throw new ApplicationFailure("notFound");
      if (recurrence.version !== change.version)
        throw new ApplicationFailure("conflict");
      const inSeries = (date: string) =>
        seriesDates(recurrence, date, date).length === 1;
      switch (change.action) {
        case "edit":
          Object.assign(recurrence, change.details);
          return recurrence;
        case "changeFuture": {
          // The past stays as it was; a new series starts at `from` with the new terms.
          const start =
            change.details.startDate >= change.from
              ? change.details.startDate
              : change.from;
          if (change.from <= recurrence.startDate) recurrence.active = false;
          else recurrence.endDate = addDays(change.from, -1);
          const next: Recurrence = {
            ...change.details,
            startDate: start,
            id: this.runtime.id(),
            version: 0,
            exceptions: [],
            links: [],
          };
          state.recurrences.push(next);
          return next;
        }
        case "skip":
        case "override":
          if (!inSeries(change.date)) throw new ApplicationFailure("invalid");
          recurrence.exceptions = [
            ...recurrence.exceptions.filter((e) => e.date !== change.date),
            change.action === "skip"
              ? { date: change.date, action: "skip" }
              : {
                  date: change.date,
                  action: "override",
                  amount: change.amount,
                },
          ];
          return recurrence;
        case "restoreOccurrence":
          recurrence.exceptions = recurrence.exceptions.filter(
            (e) => e.date !== change.date,
          );
          return recurrence;
        case "link": {
          if (!inSeries(change.date)) throw new ApplicationFailure("invalid");
          if (
            !entry ||
            entry.status !== "posted" ||
            entry.kind !== recurrence.kind
          )
            throw new ApplicationFailure("invalid");
          // One payment realizes one obligation: never linked twice anywhere.
          if (
            state.recurrences.some((r) =>
              r.links.some(
                (l) =>
                  l.entryId === change.entryId &&
                  !(r.id === id && l.date === change.date),
              ),
            )
          )
            throw new ApplicationFailure("conflict");
          recurrence.links = [
            ...recurrence.links.filter((l) => l.date !== change.date),
            { date: change.date, entryId: change.entryId },
          ];
          return recurrence;
        }
        case "unlink":
          recurrence.links = recurrence.links.filter(
            (l) => l.date !== change.date,
          );
          return recurrence;
        case "setActive":
          recurrence.active = change.active;
          if (change.endDate !== undefined) recurrence.endDate = change.endDate;
          if (recurrence.endDate && recurrence.endDate < recurrence.startDate)
            throw new ApplicationFailure("invalid");
          return recurrence;
      }
    });
  }
  async suggestions(session: string | undefined) {
    const state = await this.state(session);
    const { entries } = await this.history(session);
    return suggestRecurrences(entries, state.recurrences, state.dismissals);
  }
  async dismissSuggestion(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = dismissSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      const found = state.dismissals.find((d) => d.key === parsed.data.key);
      if (found) found.signature = parsed.data.signature;
      else {
        if (state.dismissals.length >= 500)
          throw new ApplicationFailure("capacity");
        state.dismissals.push({
          id: this.runtime.id(),
          version: 0,
          ...parsed.data,
        });
      }
      return { dismissed: true as const };
    });
  }
  /** Calendar of expected income and bills, card closings/dues and goal deadlines. */
  async agenda(session: string | undefined, input: unknown = {}) {
    const parsed = rangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const today = this.runtime.today();
    const from = parsed.data.from ?? today;
    const to = parsed.data.to ?? addDays(from, 60);
    if (daysBetween(from, to) > 366) throw new ApplicationFailure("invalid");
    const state = await this.liveState(session);
    const { entries } = await this.history(session);
    const { cards } = await this.cards.allInvoices(session);
    const items: AgendaItem[] = [];
    for (const occurrence of this.allOccurrences(state, from, to)) {
      if (occurrence.status === "skipped") continue;
      items.push({
        type: "occurrence",
        date: occurrence.date,
        effectiveDate: occurrence.effectiveDate,
        onBusinessDay: occurrence.onBusinessDay,
        title: occurrence.name,
        // Once paid, what counts is what really left the account, not what the series expected.
        amount:
          entries.find((entry) => entry.id === occurrence.entryId)?.amount ??
          occurrence.amount,
        kind: occurrence.kind,
        status: occurrence.status,
        refId: occurrence.recurrenceId,
        occurrence,
        candidates:
          occurrence.status === "expected" &&
          occurrence.date <= addDays(today, 5)
            ? linkCandidates(occurrence, entries).map((e) => ({
                id: e.id,
                date: e.date,
                amount: e.amount,
                description: e.description,
              }))
            : undefined,
      });
    }
    for (const { card, invoices } of cards)
      for (const invoice of invoices) {
        if (invoice.items.length === 0 && invoice.payments.length === 0)
          continue;
        if (invoice.closing >= from && invoice.closing <= to)
          items.push({
            type: "invoice-closing",
            date: invoice.closing,
            effectiveDate: invoice.closing,
            onBusinessDay: true,
            title: card.nickname,
            amount: invoice.total,
            kind: null,
            status: invoice.status,
            refId: card.id,
          });
        if (
          invoice.due >= from &&
          invoice.due <= to &&
          new Money(invoice.outstanding).gt(0)
        )
          items.push({
            type: "invoice-due",
            date: invoice.due,
            effectiveDate: isBusinessDay(invoice.due)
              ? invoice.due
              : nextBusinessDay(invoice.due),
            onBusinessDay: isBusinessDay(invoice.due),
            title: card.nickname,
            amount: invoice.outstanding,
            kind: "expense",
            status: invoice.status,
            refId: card.id,
          });
      }
    for (const goal of state.goals)
      if (
        goal.status === "active" &&
        goal.deadline &&
        goal.deadline >= from &&
        goal.deadline <= to
      )
        items.push({
          type: "goal-deadline",
          date: goal.deadline,
          effectiveDate: goal.deadline,
          onBusinessDay: true,
          title: goal.name,
          amount: goalProgress(goal, today, null).remaining,
          kind: null,
          status: "deadline",
          refId: goal.id,
        });
    items.sort(
      (a, b) =>
        a.effectiveDate.localeCompare(b.effectiveDate) ||
        a.title.localeCompare(b.title),
    );
    return { from, to, items };
  }

  // ---- goals ----
  async goals(session: string | undefined) {
    const state = await this.state(session);
    const today = this.runtime.today();
    const { ledger } = await this.history(session);
    const balances = new Map(
      (await this.balances.summaries(session)).map((b) => [
        b.accountId,
        b.presentation,
      ]),
    );
    const base = (goal: Goal) =>
      essentialMonthly(
        this.budgetEntries(ledger.entries, ledger.rates),
        new Set(goal.essentialCategoryIds),
        today,
      );
    return {
      today,
      items: state.goals
        .filter((g) => g.status !== "archived")
        .map((goal) => ({
          goal,
          progress: goalProgress(goal, today, base(goal)),
        })),
      archived: state.goals.filter((g) => g.status === "archived"),
      allocations: allocations(
        state.goals.filter((g) => g.status === "active"),
        balances,
      ),
      totalReserved: state.goals
        .reduce((sum, g) => sum.plus(reserved(g)), new Money(0))
        .toFixed(2),
    };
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
    return this.repository.change(context, (state) => {
      if (state.goals.length >= 200) throw new ApplicationFailure("capacity");
      const goal: Goal = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        status: "active",
        contributions: [],
      };
      state.goals.push(goal);
      return goal;
    });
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
    return this.repository.change(context, (state) => {
      const goal = state.goals.find((item) => item.id === id);
      if (!goal) throw new ApplicationFailure("notFound");
      if (change.action === "contribute") {
        // A repeated request returns the contribution already recorded.
        if (goal.contributions.some((c) => c.id === change.requestId))
          return goal;
      }
      if (goal.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") Object.assign(goal, change.details);
      else if (change.action === "contribute") {
        if (goal.status !== "active") throw new ApplicationFailure("invalid");
        if (goal.contributions.length >= 1000)
          throw new ApplicationFailure("capacity");
        if (reserved(goal).plus(change.amount).lt(0))
          throw new ApplicationFailure("invalid");
        goal.contributions.push({
          id: change.requestId,
          date: change.date,
          amount: change.amount,
          note: change.note,
        });
      } else goal.status = change.status;
      return goal;
    });
  }

  // ---- projection and scenarios ----
  private async projectionBase(session: string | undefined) {
    const state = await this.liveState(session);
    const today = this.runtime.today();
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = (await this.accounts.list(accountContext)).filter(
      (a) => !a.archived,
    );
    const summaries = await this.balances.summaries(session);
    const { ledger } = await this.history(session);
    const { cards } = await this.cards.allInvoices(session);
    return { state, today, accounts, summaries, ledger, cards };
  }
  async projection(session: string | undefined, input: unknown = {}) {
    const parsed = projectionQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { state, today, accounts, summaries, ledger, cards } =
      await this.projectionBase(session);
    const horizon = addDays(today, 366);
    const all = this.allOccurrences(state, today, horizon);
    const nextIncome = all.find(
      (o) =>
        o.kind === "income" &&
        o.status === "expected" &&
        o.effectiveDate > today,
    );
    const until =
      parsed.data.until ?? nextIncome?.effectiveDate ?? addDays(today, 30);
    if (until < today || daysBetween(today, until) > 366)
      throw new ApplicationFailure("invalid");
    const invoices: DueInvoice[] = cards.flatMap(({ card, invoices: list }) =>
      list
        .filter((i) => i.items.length > 0 && new Money(i.outstanding).gt(0))
        .map((i) => ({
          cardId: card.id,
          cycle: i.cycle,
          due: i.due,
          outstanding: i.outstanding,
          accountId: card.payAccountId,
        })),
    );
    const pending: PendingMovement[] = ledger.entries
      .filter((e) => e.status === "pending")
      .flatMap((e) =>
        legs(e).flatMap((leg) => {
          const amount = toPresentation(
            leg.amount,
            leg.currency,
            leg.date,
            ledger.rates,
          ).value;
          return amount === null
            ? []
            : [{ accountId: leg.accountId, date: leg.date, amount }];
        }),
      );
    const result = projectCash({
      today,
      until,
      accounts: accounts.map((a) => ({
        id: a.id,
        name: a.nickname,
        // Foreign accounts enter by their converted value; without a rate they limit the figure.
        balance:
          summaries.find((s) => s.accountId === a.id)?.presentation ?? null,
      })),
      occurrences: all,
      invoices,
      pending,
      reservations: state.goals.map((g) => ({
        accountId: g.accountId,
        amount: reserved(g).toFixed(2),
      })),
      deductReservations: parsed.data.deductReservations !== "false",
    });
    return {
      today,
      automaticUntil: !parsed.data.until,
      nextIncome: nextIncome?.effectiveDate ?? null,
      deductReservations: parsed.data.deductReservations !== "false",
      projection: result,
    };
  }
  async scenarios(session: string | undefined) {
    const state = await this.state(session);
    return {
      active: state.scenarios.filter((s) => !s.archived),
      archived: state.scenarios.filter((s) => s.archived),
    };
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
    return this.repository.change(context, (state) => {
      if (state.scenarios.length >= 100)
        throw new ApplicationFailure("capacity");
      const scenario: Scenario = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        archived: false,
      };
      state.scenarios.push(scenario);
      return scenario;
    });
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
    return this.repository.change(context, (state) => {
      const scenario = state.scenarios.find((item) => item.id === id);
      if (!scenario) throw new ApplicationFailure("notFound");
      if (scenario.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") Object.assign(scenario, change.details);
      else scenario.archived = change.archived;
      return scenario;
    });
  }
  /** Runs a saved scenario or an unsaved draft. Never writes a movement. */
  async runScenario(
    session: string | undefined,
    source: { id: string } | { draft: unknown },
  ) {
    const base = await this.projectionBase(session);
    let scenario: { name: string; horizon: number; adjustments: Adjustment[] };
    if ("id" in source) {
      const found = base.state.scenarios.find((s) => s.id === source.id);
      if (!found) throw new ApplicationFailure("notFound");
      scenario = found;
    } else {
      const parsed = scenarioDetailsSchema.safeParse(source.draft);
      if (!parsed.success) throw new ApplicationFailure("invalid");
      scenario = parsed.data;
    }
    const month = base.today.slice(0, 7);
    const months = Array.from({ length: scenario.horizon }, (_, i) =>
      addMonths(month, i),
    );
    const end = `${months.at(-1)}-31`;
    const occurrences = this.allOccurrences(base.state, base.today, end);
    const known = base.summaries.filter(
      (s) =>
        base.accounts.some((a) => a.id === s.accountId) &&
        s.presentation !== null,
    );
    const complete = known.length === base.accounts.length && known.length > 0;
    const startBalance = complete
      ? known
          .reduce((sum, s) => sum.plus(s.presentation!), new Money(0))
          .toFixed(2)
      : null;
    const invoicesByMonth: Record<string, string> = {};
    for (const { invoices } of base.cards)
      for (const invoice of invoices) {
        if (invoice.items.length === 0 || !new Money(invoice.outstanding).gt(0))
          continue;
        const key = invoice.due.slice(0, 7);
        if (invoice.due < base.today) continue;
        invoicesByMonth[key] = new Money(invoicesByMonth[key] ?? "0")
          .plus(invoice.outstanding)
          .toFixed(2);
      }
    const baseline = cashSeries({
      startBalance,
      months,
      occurrences,
      invoicesByMonth,
      adjustments: [],
    });
    const simulated = cashSeries({
      startBalance,
      months,
      occurrences,
      invoicesByMonth,
      adjustments: scenario.adjustments,
    });
    return {
      name: scenario.name,
      months,
      baseline,
      scenario: simulated,
      comparison: compareSeries(baseline, simulated),
      // Premises the user can review and change; nothing here is observed history.
      premises: {
        recurrencesOnly: true,
        startBalanceKnown: startBalance !== null,
        creditLimitIgnored: true,
        adjustments: scenario.adjustments,
      },
    };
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
    await this.repository.change(context, (draft) => {
      const target = draft.recurrences.find((item) => item.id === id);
      if (!target) throw new ApplicationFailure("notFound");
      target.links = [
        ...target.links.filter((link) => link.date !== body.date),
        { date: body.date, entryId: entry.id },
      ];
    });
    return entry;
  }

  // ---- subscriptions ----
  /** Hypotheses for review; nothing is concluded about whether a service is used. */
  async recurrenceInsights(session: string | undefined) {
    const state = await this.liveState(session);
    const { entries } = await this.history(session);
    const dismissed = new Set(state.dismissals.map((item) => item.key));
    return {
      signals: recurrenceSignals(state.recurrences, entries).filter(
        (signal) => !dismissed.has(signal.key),
      ),
      similar: similarRecurrences(state.recurrences).filter(
        (pair) => !dismissed.has(pair.key),
      ),
    };
  }

  // ---- envelopes ----
  async envelopes(session: string | undefined, input: unknown = {}) {
    const parsed = monthQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const month = parsed.data.month ?? this.runtime.today().slice(0, 7);
    const state = await this.state(session);
    const { ledger } = await this.history(session);
    const entries = this.budgetEntries(ledger.entries, ledger.rates);
    const parents = new Map(
      ledger.labels
        .filter((l) => l.type === "category")
        .map((l) => [l.id, l.parentId]),
    );
    const active = state.envelopes.filter((item) => !item.archived);
    return {
      month,
      categories: ledger.labels.filter((l) => l.type === "category"),
      toAssign: toAssign(active, month, entries),
      items: active.map((envelope) => ({
        envelope,
        result: envelopeMonth(envelope, month, { entries, parents }),
      })),
      archived: state.envelopes.filter((item) => item.archived),
    };
  }
  async createEnvelope(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "planning:write");
    const parsed = envelopeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      if (state.envelopes.length >= 100)
        throw new ApplicationFailure("capacity");
      const envelope: Envelope = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        archived: false,
        allocations: {},
      };
      state.envelopes.push(envelope);
      return envelope;
    });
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
    return this.repository.change(context, (state) => {
      const envelope = state.envelopes.find((item) => item.id === id);
      if (!envelope) throw new ApplicationFailure("notFound");
      if (envelope.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "allocate")
        envelope.allocations[change.month] = change.amount;
      else if (change.action === "edit") {
        envelope.name = change.name;
        envelope.categoryIds = change.categoryIds;
      } else if (change.action === "move") {
        // Moving between envelopes changes no total: it is one operation, atomically.
        const other = state.envelopes.find((item) => item.id === change.toId);
        if (!other || other.id === id) throw new ApplicationFailure("notFound");
        const value = new Money(change.amount);
        envelope.allocations[change.month] = new Money(
          envelope.allocations[change.month] ?? "0",
        )
          .minus(value)
          .toFixed(2);
        other.allocations[change.month] = new Money(
          other.allocations[change.month] ?? "0",
        )
          .plus(value)
          .toFixed(2);
      } else envelope.archived = change.archived;
      return envelope;
    });
  }
}

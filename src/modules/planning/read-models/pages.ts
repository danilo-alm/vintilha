import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/contracts/failures";
import type { AccountType } from "@/modules/accounts/domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { allCardInvoices } from "@/modules/cards/read-models/cards";
import { categoriesInOrder } from "@/modules/transactions/domain/categories";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import {
  monthQuerySchema,
  projectionQuerySchema,
  rangeSchema,
} from "../contracts/validation";
import { addDays, daysBetween, weekday } from "../domain/calendar";
import type { PlanningState } from "../domain/state";
import {
  agendaLines,
  agendaSections,
  monthlySeries,
  overdueInvoices,
  trailAhead,
} from "./agenda";
import {
  byDeadline,
  envelopeIdeas,
  monthPlace,
  neededPerMonth,
  withoutLimit,
} from "./areas";
import {
  agendaView,
  allOccurrences,
  budgetFactsOf,
  budgetsPageView,
  budgetsView,
  dueMovements,
  envelopesPageView,
  envelopesView,
  freeToSpendView,
  goalsPageView,
  goalsView,
  liveState,
  planningSummary,
  projectionView,
  recurrenceInsightsView,
  recurrencesView,
  scenariosView,
  suggestionsView,
} from "./planning";

/**
 * Everything the planning screens read, as both the server and the browser hold it. Each view
 * takes only the sources it uses, so the server loads no more than before.
 */
export interface PlanningSources {
  /** Planning as stored; occurrences realized by removed movements come back through `liveState`. */
  state: PlanningState;
  ledger: Pick<LedgerState, "entries" | "labels" | "rates">;
  accounts: readonly {
    id: string;
    nickname: string;
    institutionId: string | null;
    type: AccountType;
    currency: string;
    archived: boolean;
  }[];
  summaries: readonly Pick<BalanceSummary, "accountId" | "presentation">[];
  invoices: Pick<ReturnType<typeof allCardInvoices>, "cards" | "charges">;
  today: string;
}
type Needs<K extends keyof PlanningSources> = Pick<PlanningSources, K>;

const parse = <T>(
  schema: { safeParse(input: unknown): { success: boolean; data?: T } },
  input: unknown,
): T => {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ApplicationFailure("invalid");
  return parsed.data as T;
};

/** A screen query that is invalid or names something unknown falls back to the default view. */
function orDefault<T>(view: (input: unknown) => T, input: unknown): T {
  try {
    return view(input);
  } catch (error) {
    if (
      !isApplicationFailure(error) ||
      !["invalid", "notFound"].includes(error.code)
    )
      throw error;
    return view({});
  }
}

const categoriesOf = (ledger: PlanningSources["ledger"]) =>
  categoriesInOrder(
    ledger.labels.filter((label) => label.type === "category"),
  ).map(({ id, name, icon, parentId }) => ({ id, name, icon, parentId }));

export function budgetsOf(
  sources: Needs<"state" | "ledger" | "invoices" | "today">,
  input: unknown = {},
) {
  const { state, ledger, invoices, today } = sources;
  return budgetsView(
    { state, ledger, charges: invoices.charges, today },
    parse(monthQuerySchema, input),
  );
}

export function envelopesOf(sources: PlanningSources, input: unknown = {}) {
  const { invoices, ...rest } = sources;
  return envelopesView(
    { ...rest, charges: invoices.charges, cards: invoices.cards },
    parse(monthQuerySchema, input),
  );
}

/** Calendar of expected income and bills, card closings/dues and goal deadlines. */
export function agendaOf(
  sources: Needs<"state" | "ledger" | "invoices" | "today">,
  input: unknown = {},
) {
  const { state, ledger, invoices, today } = sources;
  return agendaView(
    {
      live: liveState(state, ledger.entries),
      ledger,
      cards: invoices.cards,
      today,
    },
    parse(rangeSchema, input),
  );
}

export function goalsOf(
  sources: Needs<"state" | "ledger" | "summaries" | "today">,
) {
  return goalsView(sources);
}

export function projectionOf(
  sources: Needs<
    "state" | "ledger" | "accounts" | "summaries" | "invoices" | "today"
  >,
  input: unknown = {},
) {
  const { state, ledger, accounts, summaries, invoices, today } = sources;
  return projectionView(
    {
      live: liveState(state, ledger.entries),
      ledger,
      cards: invoices.cards,
      accounts,
      summaries,
      today,
    },
    parse(projectionQuerySchema, input),
  );
}

/** What is left to spend before the next income. */
export function freeToSpendOf(
  sources: Needs<
    "state" | "ledger" | "accounts" | "summaries" | "invoices" | "today"
  >,
) {
  const { state, ledger, accounts, summaries, invoices, today } = sources;
  return freeToSpendView({
    live: liveState(state, ledger.entries),
    ledger,
    cards: invoices.cards,
    accounts,
    summaries,
    today,
  });
}

/** Days of the balance ahead, whatever the period of the projection. */
const ahead = 60;

/** The accounts of daily use in the next days; null without a known balance. */
function aheadOf(
  { state, ledger, invoices, today }: PlanningSources,
  free: ReturnType<typeof freeToSpendOf>,
) {
  return (
    free && {
      until: addDays(today, ahead),
      steps: trailAhead(
        free,
        {
          occurrences: allOccurrences(
            liveState(state, ledger.entries),
            today,
            addDays(today, ahead),
          ),
          ...dueMovements({ ledger, cards: invoices.cards, today }),
          cards: invoices.cards.map(({ card }) => card),
        },
        { today, days: ahead },
      ),
    }
  );
}

/** Only the values and rows shown on the planning home of the app; detail remains in each area. */
export function planningSummaryPage(sources: PlanningSources) {
  const { ledger, invoices, today } = sources;
  const free = freeToSpendOf(sources);
  const agenda = agendaOf(sources);
  return {
    today,
    ...planningSummary({
      goals: goalsOf(sources),
      budgets: budgetsOf(sources),
      free,
    }),
    icons: categoriesOf(ledger).map(({ id, icon }) => ({ id, icon })),
    agenda: agendaLines(
      [...overdueInvoices(invoices.cards, today), ...agenda.items].filter(
        (item) => item.type !== "invoice-closing" && item.status !== "realized",
      ),
      { accounts: sources.accounts, cards: invoices.cards },
    ).slice(0, 5),
    trail: aheadOf(sources, free),
  };
}

/** The limits screen needs category names and editable budgets, not full label records. */
export function budgetsPage(
  sources: Needs<"state" | "ledger" | "invoices" | "today">,
  input: unknown = {},
) {
  const { state, ledger, invoices, today } = sources;
  const page = budgetsPageView(
    orDefault((query) => budgetsOf(sources, query), input),
  );
  return {
    ...page,
    categories: categoriesOf(ledger),
    place: monthPlace(page.month, today),
    withoutLimit: withoutLimit(
      state.budgets,
      page.categories,
      page.month,
      budgetFactsOf(
        { state, ledger, charges: invoices.charges, today },
        page.month,
      ),
    ),
  };
}

export function envelopesPage(sources: PlanningSources, input: unknown = {}) {
  return {
    ...envelopesPageView(
      orDefault((query) => envelopesOf(sources, query), input),
    ),
    categories: categoriesOf(sources.ledger),
    ideas: envelopeIdeas(sources.state.budgets, sources.state.envelopes),
  };
}

export function goalsPage(
  sources: Needs<"state" | "ledger" | "accounts" | "summaries" | "today">,
) {
  const page = goalsPageView(
    goalsOf(sources),
    sources.accounts.map(
      ({ id, nickname, archived, institutionId, type, currency }) => ({
        id,
        nickname,
        archived,
        institutionId,
        type,
        currency,
      }),
    ),
    sources.ledger,
  );
  return {
    ...page,
    view: {
      ...page.view,
      items: byDeadline(page.view.items),
      perMonth: neededPerMonth(page.view.items),
    },
    categories: categoriesOf(sources.ledger),
  };
}

export function projectionPage(sources: PlanningSources, input: unknown = {}) {
  return {
    view: orDefault((query) => projectionOf(sources, query), input),
    /** The next 60 days of the accounts of daily use; it does not follow the period chosen. */
    ahead: aheadOf(sources, freeToSpendOf(sources)),
    scenarios: { active: scenariosView(sources.state).active },
    categories: categoriesOf(sources.ledger),
    accounts: sources.accounts.map(({ id, institutionId, type }) => ({
      id,
      institutionId,
      type,
    })),
    cards: sources.invoices.cards.map(({ card }) => ({
      id: card.id,
      nickname: card.nickname,
      institutionId: card.institutionId,
    })),
  };
}

/** Weeks that the calendar shows at once. */
export const calendarWeeks = 5;

const isDay = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** The first Sunday of the calendar: the week asked for, the first of a month, or the current one. */
export function calendarStart(
  input: { start?: string; month?: string; day?: string },
  today: string,
) {
  const near = (value: string) => Math.abs(daysBetween(today, value)) < 3660;
  const asked = isDay(input.start)
    ? input.start
    : typeof input.month === "string" &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)
      ? `${input.month}-01`
      : today;
  const day = near(asked) ? asked : today;
  return addDays(day, -weekday(day));
}

/** The agenda shows five weeks as a calendar or a list over a chosen range. */
export function agendaPage(
  sources: Needs<"state" | "ledger" | "accounts" | "invoices" | "today">,
  input: {
    view?: string;
    month?: string;
    start?: string;
    from?: string;
    to?: string;
  } = {},
) {
  const { state, ledger, today, invoices } = sources;
  const calendar = input.view === "calendar";
  const start = calendarStart(input, today);
  const range = Object.fromEntries(
    Object.entries({ from: input.from, to: input.to }).filter(
      ([, value]) => typeof value === "string" && value,
    ),
  );
  const query = calendar
    ? // A date of the week before may still take the money within these ones.
      { from: addDays(start, -7), to: addDays(start, calendarWeeks * 7 - 1) }
    : range;
  const chosen = Object.keys(range).length > 0;
  const recurrences = recurrencesView(state, today).map(
    ({ recurrence, next }) => ({
      recurrence: {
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
      },
      next,
    }),
  );
  const agenda = orDefault((asked) => agendaOf(sources, asked), query);
  const lines = agendaLines(
    calendar || chosen
      ? agenda.items
      : [...overdueInvoices(invoices.cards, today), ...agenda.items],
    { accounts: sources.accounts, cards: invoices.cards },
  );
  const income = agenda.items.find(
    (item) =>
      item.kind === "income" &&
      item.status === "expected" &&
      item.effectiveDate > today,
  );
  return {
    today,
    start,
    agenda: { ...agenda, items: lines },
    /** A range chosen by the person is read by month; the usual one stops first at the next income. */
    chosen,
    sections: agendaSections(lines, {
      to: agenda.to,
      eve: chosen || !income ? null : addDays(income.effectiveDate, -1),
    }),
    recurrences,
    series: monthlySeries(recurrences),
    suggestions: suggestionsView(state, ledger),
    insights: recurrenceInsightsView(liveState(state, ledger.entries), ledger),
    accounts: sources.accounts.map(
      ({ id, nickname, currency, archived, institutionId, type }) => ({
        id,
        nickname,
        currency,
        archived,
        institutionId,
        type,
      }),
    ),
    categories: categoriesOf(ledger),
  };
}

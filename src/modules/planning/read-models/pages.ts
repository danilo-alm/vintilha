import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/contracts/failures";
import type { AccountType } from "@/modules/accounts/domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { allCardInvoices } from "@/modules/cards/read-models/cards";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import {
  monthQuerySchema,
  projectionQuerySchema,
  rangeSchema,
} from "../contracts/validation";
import { addDays, daysInMonthOf } from "../domain/calendar";
import type { PlanningState } from "../domain/state";
import {
  agendaView,
  budgetsPageView,
  budgetsView,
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
  ledger.labels
    .filter((label) => label.type === "category")
    .map(({ id, name }) => ({ id, name }));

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

export function envelopesOf(
  sources: Needs<"state" | "ledger" | "today">,
  input: unknown = {},
) {
  return envelopesView(sources, parse(monthQuerySchema, input));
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

/** Only the values and rows shown on the planning home; detail remains in each area. */
export function planningSummaryPage(sources: PlanningSources) {
  let projection: ReturnType<typeof projectionOf> | undefined;
  try {
    projection = projectionOf(sources);
  } catch (error) {
    if (
      !isApplicationFailure(error) ||
      !["invalid", "notFound"].includes(error.code)
    )
      throw error;
  }
  return planningSummary({
    projection,
    goals: goalsOf(sources),
    budgets: budgetsOf(sources),
    agenda: agendaOf(sources),
    free: freeToSpendOf(sources),
  });
}

/** The limits screen needs category names and editable budgets, not full label records. */
export function budgetsPage(
  sources: Needs<"state" | "ledger" | "invoices" | "today">,
  input: unknown = {},
) {
  return budgetsPageView(
    orDefault((query) => budgetsOf(sources, query), input),
  );
}

export function envelopesPage(
  sources: Needs<"state" | "ledger" | "today">,
  input: unknown = {},
) {
  return envelopesPageView(
    orDefault((query) => envelopesOf(sources, query), input),
  );
}

export function goalsPage(
  sources: Needs<"state" | "ledger" | "accounts" | "summaries" | "today">,
) {
  return goalsPageView(
    goalsOf(sources),
    sources.accounts.map(({ id, nickname, archived }) => ({
      id,
      nickname,
      archived,
    })),
    sources.ledger,
  );
}

export function projectionPage(sources: PlanningSources, input: unknown = {}) {
  return {
    view: orDefault((query) => projectionOf(sources, query), input),
    scenarios: { active: scenariosView(sources.state).active },
    categories: categoriesOf(sources.ledger),
  };
}

/** The agenda shows a month grid (with the week before it) or a list over a chosen range. */
export function agendaPage(
  sources: Needs<"state" | "ledger" | "accounts" | "invoices" | "today">,
  input: { view?: string; month?: string; from?: string; to?: string } = {},
) {
  const { state, ledger, today } = sources;
  const month =
    typeof input.month === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)
      ? input.month
      : today.slice(0, 7);
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonthOf(Number(month.slice(0, 4)), Number(month.slice(5, 7)))).padStart(2, "0")}`;
  const query =
    input.view === "calendar"
      ? { from: addDays(first, -7), to: last }
      : Object.fromEntries(
          Object.entries({ from: input.from, to: input.to }).filter(
            ([, value]) => typeof value === "string" && value,
          ),
        );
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
  return {
    today,
    agenda: orDefault((range) => agendaOf(sources, range), query),
    recurrences,
    suggestions: suggestionsView(state, ledger),
    insights: recurrenceInsightsView(liveState(state, ledger.entries), ledger),
    accounts: sources.accounts.map(({ id, nickname, currency, archived }) => ({
      id,
      nickname,
      currency,
      archived,
    })),
    categories: categoriesOf(ledger),
  };
}

import { z } from "zod";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import { addMonths, daysInMonth } from "@/modules/cards/domain/card";
import type { Investments } from "@/modules/investments/application/investments";
import type { Planning } from "@/modules/planning/application/planning";
import { addDays } from "@/modules/planning/domain/calendar";
import type { Review } from "@/modules/review/application/review";
import type { Ledger } from "@/modules/transactions/application/ledger";
import { Money } from "@/modules/transactions/domain/ledger";

const querySchema = z
  .object({
    /** Month to look at; defaults to the current one. */
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
    accountIds: z.array(z.string().uuid()).max(100).optional(),
  })
  .strict();
/** The month in one place (RF-06). Every number comes from the use case of its own area. */
export class Overview {
  constructor(
    private readonly access: IdentityAccess,
    private readonly services: {
      ledger: Ledger;
      balances: Balances;
      cards: Cards;
      planning: Planning;
      investments: Investments;
      review: Review;
    },
    private readonly today: () => string,
  ) {}
  async month(session: string | undefined, input: unknown = {}) {
    await this.access.authorize(session, "ledger:read");
    const parsed = querySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { ledger, cards, planning, investments, review } = this.services;
    const today = this.today();
    const month = parsed.data.month ?? today.slice(0, 7);
    const inProgress = month === today.slice(0, 7);
    const lastDay = daysInMonth(month);
    const untilDay = inProgress ? Number(today.slice(8, 10)) : lastDay;
    const previous = addMonths(month, -1);
    const pad = (value: number) => String(value).padStart(2, "0");
    const period = {
      from: `${month}-01`,
      to: `${month}-${pad(untilDay)}`,
    };
    // A month in progress is compared with the same days of the previous one, never its whole.
    const reference = {
      from: `${previous}-01`,
      to: `${previous}-${pad(Math.min(untilDay, daysInMonth(previous)))}`,
    };
    const filter = parsed.data.accountIds
      ? { accountIds: parsed.data.accountIds }
      : {};
    // Sequential on purpose: each read holds a pooled connection, and one page must not take them
    // all at once while session checks and other requests wait.
    const current = await ledger.query(session, { ...period, ...filter });
    const before = await ledger.query(session, { ...reference, ...filter });
    const change = (now?: string, then?: string) => {
      if (now === undefined || then === undefined) return null;
      const base = new Money(then);
      return {
        amount: new Money(now).minus(base).toFixed(2),
        percent: base.isZero()
          ? null
          : new Money(now).minus(base).div(base.abs()).times(100).toFixed(1),
      };
    };
    const cardOverview = await cards.overview(session);
    const agenda = await planning.agenda(session, {
      from: today,
      to: addDays(today, 14),
    });
    const budgets = await planning.budgets(session, { month });
    const goals = await planning.goals(session);
    const series = await investments.netWorthSeries(session, 6);
    const queue = await review.counts(session);
    const overall = budgets.items.find(
      ({ budget }) => budget.categoryId === null,
    );
    return {
      month,
      today,
      period,
      reference,
      inProgress,
      totals: current.totals,
      referenceTotals: before.totals,
      comparison: {
        income: change(current.totals?.income, before.totals?.income),
        expense: change(current.totals?.expense, before.totals?.expense),
        result: change(current.totals?.result, before.totals?.result),
      },
      merchants: current.merchants,
      categories: current.charts.categories.slice(0, 5),
      unconverted: current.unconverted.length,
      invoices: cardOverview.map((item) => ({
        cardId: item.card.id,
        nickname: item.card.nickname,
        institutionId: item.card.institutionId,
        open: item.open
          ? {
              total: item.open.total,
              due: item.open.due,
              cycle: item.open.cycle,
            }
          : null,
        pending: item.pending.map((invoice) => ({
          cycle: invoice.cycle,
          outstanding: invoice.outstanding,
          due: invoice.due,
          status: invoice.status,
        })),
      })),
      agenda: agenda.items.slice(0, 8).map((item) => ({
        type: item.type,
        date: item.effectiveDate,
        title: item.title,
        amount: item.amount,
        kind: item.kind,
        status: item.status,
      })),
      budget: overall
        ? {
            name: overall.budget.name,
            limit: overall.result.limit,
            available: overall.result.available,
            percent: overall.result.percent,
            state: overall.result.state,
          }
        : null,
      goals: goals.items.slice(0, 3).map((item) => ({
        id: item.goal.id,
        name: item.goal.name,
        percent: item.progress.percent,
        remaining: item.progress.remaining,
      })),
      netWorth: series.map((point) => ({
        date: point.date,
        total: point.total,
        limited: point.limitations.length > 0,
      })),
      review: queue,
    };
  }
}

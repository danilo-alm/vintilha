import { z } from "zod";
import {
  ApplicationFailure,
  isApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Accounts } from "@/modules/accounts/application/accounts";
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
      accounts: Accounts;
      ledger: Ledger;
      balances: Balances;
      cards: Cards;
      planning: Planning;
      investments: Investments;
      review: Review;
    },
    private readonly today: () => string,
  ) {}

  /** The private home response contains its visible summaries, not whole ledger results. */
  async page(session: string | undefined, input: unknown = {}) {
    await this.access.authorize(session, "ledger:read");
    const accounts = (await this.services.accounts.list(session))
      .filter((account) => !account.archived)
      .map(({ id, nickname, currency }) => ({ id, nickname, currency }));
    const labels = accounts.length
      ? (await this.services.ledger.labels(session)).map(
          ({ id, name, type, icon, parentId }) => ({
            id,
            name,
            type,
            icon,
            parentId,
          }),
        )
      : [];
    const empty = { accounts, labels, data: null, monthly: [], balance: null };
    if (!accounts.length) return empty;

    try {
      const parsed = querySchema.safeParse(input);
      if (!parsed.success) throw new ApplicationFailure("invalid");
      const month = await this.month(session, parsed.data);
      const accountIds = parsed.data.accountIds ?? [];
      const history = await this.services.ledger.query(session, {
        from: `${addMonths(month.month, -5)}-01`,
        to: month.period.to,
        ...(accountIds.length ? { accountIds } : {}),
      });
      const summaries = (
        await this.services.balances.summaries(session)
      ).filter(
        (summary) =>
          accounts.some((account) => account.id === summary.accountId) &&
          (!accountIds.length || accountIds.includes(summary.accountId)),
      );
      const calculated = summaries.filter(
        (summary) => summary.presentation !== null,
      );
      const invoiceRows = month.invoices
        .flatMap((card) => [
          ...card.pending.map((invoice) => ({
            cardId: card.cardId,
            nickname: card.nickname,
            institutionId: card.institutionId,
            cycle: invoice.cycle,
            amount: invoice.outstanding,
            due: invoice.due,
            status: invoice.status as string,
          })),
          ...(card.open
            ? [
                {
                  cardId: card.cardId,
                  nickname: card.nickname,
                  institutionId: card.institutionId,
                  cycle: card.open.cycle,
                  amount: card.open.total,
                  due: card.open.due,
                  status: "open",
                },
              ]
            : []),
        ])
        .sort((a, b) => a.due.localeCompare(b.due));
      return {
        accounts,
        labels,
        data: {
          month: month.month,
          today: month.today,
          period: month.period,
          reference: month.reference,
          inProgress: month.inProgress,
          totals: month.totals
            ? {
                income: month.totals.income,
                expense: month.totals.expense,
                result: month.totals.result,
              }
            : null,
          comparison: month.comparison,
          unconverted: month.unconverted,
          invoices: {
            hasCards: month.invoices.length > 0,
            more: Math.max(0, invoiceRows.length - 5),
            rows: invoiceRows.slice(0, 5),
          },
          agenda: month.agenda
            .filter((item) => !item.type.startsWith("invoice"))
            .slice(0, 5)
            .map(({ type, date, title, amount, kind }) => ({
              type,
              date,
              title,
              amount,
              kind,
            })),
          review: month.review,
          budget: month.budget
            ? {
                limit: month.budget.limit,
                available: month.budget.available,
                percent: month.budget.percent,
                state: month.budget.state,
              }
            : null,
          goals: month.goals.map(({ id, name, percent }) => ({
            id,
            name,
            percent,
          })),
          netWorth: month.netWorth,
          categories: month.categories.map(({ categoryId, name, amount }) => ({
            categoryId,
            name,
            amount,
          })),
          merchants: month.merchants.map(({ name, amount, count }) => ({
            name,
            amount,
            count,
          })),
        },
        monthly: history.charts.monthly.map((point) => ({
          month: point.month,
          income: point.income,
          expense: point.expense,
          hasIncome: point.incomeIds.length > 0,
          hasExpense: point.expenseIds.length > 0,
        })),
        balance: {
          knownCount: calculated.length,
          total: calculated.length
            ? calculated
                .reduce(
                  (sum, summary) => sum.plus(summary.presentation!),
                  new Money(0),
                )
                .toFixed(2)
            : null,
          missing: summaries.length - calculated.length,
          beforeReference: summaries.reduce(
            (sum, summary) => sum + summary.movementsBeforeReference,
            0,
          ),
        },
      };
    } catch (error) {
      if (
        isApplicationFailure(error) &&
        ["invalid", "notFound"].includes(error.code)
      )
        return empty;
      throw error;
    }
  }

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

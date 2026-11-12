import { z } from "zod";
import {
  ApplicationFailure,
  isApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Accounts } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import { addMonths } from "@/modules/cards/domain/card";
import type { Investments } from "@/modules/investments/application/investments";
import type { Planning } from "@/modules/planning/application/planning";
import { addDays } from "@/modules/planning/domain/calendar";
import type { Review } from "@/modules/review/application/review";
import type { Ledger } from "@/modules/transactions/application/ledger";
import {
  monthPeriods,
  overviewMonth,
  overviewPage,
} from "../read-models/overview";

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
      return overviewPage({ accounts, labels, month, history, summaries });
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
    const { month, inProgress, period, reference } = monthPeriods(
      today,
      parsed.data.month,
    );
    const filter = parsed.data.accountIds
      ? { accountIds: parsed.data.accountIds }
      : {};
    // Sequential on purpose: each read holds a pooled connection, and one page must not take them
    // all at once while session checks and other requests wait.
    const current = await ledger.query(session, { ...period, ...filter });
    const before = await ledger.query(session, { ...reference, ...filter });
    const cardOverview = await cards.overview(session);
    const agenda = await planning.agenda(session, {
      from: today,
      to: addDays(today, 14),
    });
    const budgets = await planning.budgets(session, { month });
    const goals = await planning.goals(session);
    const series = await investments.netWorthSeries(session, 6);
    const queue = await review.counts(session);
    return overviewMonth({
      month,
      today,
      period,
      reference,
      inProgress,
      current,
      before,
      cardOverview,
      agenda,
      budgets,
      goals,
      series,
      queue,
    });
  }
}

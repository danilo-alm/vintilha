import {
  ApplicationFailure,
  isApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Accounts } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import type { Planning } from "@/modules/planning/application/planning";
import type { Review } from "@/modules/review/application/review";
import type { Ledger } from "@/modules/transactions/application/ledger";
import {
  overviewMonth,
  overviewPage,
  overviewRequests,
  overviewSummaries,
  overviewSupport,
} from "../read-models/overview";

import { overviewQuerySchema as querySchema } from "../contracts/validation";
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
    const { accounts, labels } = overviewSupport(
      await this.services.accounts.list(session),
      await this.services.ledger.labels(session),
    );
    const empty = { accounts, labels, data: null, monthly: [], balance: null };
    if (!accounts.length) return empty;

    try {
      const parsed = querySchema.safeParse(input);
      if (!parsed.success) throw new ApplicationFailure("invalid");
      const month = await this.month(session, parsed.data);
      const plan = overviewRequests(this.today(), parsed.data);
      const history = await this.services.ledger.query(session, plan.history);
      const summaries = overviewSummaries(
        await this.services.balances.summaries(session),
        accounts,
        parsed.data.accountIds,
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
    const plan = overviewRequests(today, parsed.data);
    // Sequential on purpose: each read holds a pooled connection, and one page must not take them
    // all at once while session checks and other requests wait.
    const current = await ledger.query(session, plan.current);
    const before = await ledger.query(session, plan.before);
    const cardOverview = await cards.overview(session);
    const agenda = await planning.agenda(session, plan.agenda);
    const budgets = await planning.budgets(session, { month: plan.month });
    const goals = await planning.goals(session);
    const series = await investments.netWorthSeries(
      session,
      plan.netWorthMonths,
    );
    const free = await planning.freeToSpend(session);
    const queue = await review.counts(session);
    const purchases = parsed.data.accountIds
      ? null
      : await cards.purchases(session, plan.month);
    const { month, inProgress, period, reference } = plan;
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
      free,
      queue,
      purchases,
      labels: await ledger.labels(session),
    });
  }
}

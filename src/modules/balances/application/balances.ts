import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import { legs, Money } from "@/modules/transactions/domain/ledger";
import {
  type BalanceReference,
  type BalancesState,
  type BalanceSummary,
} from "../domain/balance";
import { referenceSchema } from "../contracts/validation";
import { setBalanceReference } from "../commands/set-reference";
import {
  balanceSummaries,
  balancesOn,
  type BalanceSources,
} from "../read-models/balances";

export { referenceSchema };

export interface BalanceRepository {
  list(context: AccessContext): Promise<BalanceReference[]>;
  /** Applies a command to the stored references in one transaction. */
  change<T>(
    context: AccessContext,
    change: (state: BalancesState) => T,
  ): Promise<T>;
}

/** Latest closed or started conciliation of each account; the bank figure lives there. */
export interface StatementReader {
  latestStatements(
    context: AccessContext,
  ): Promise<{ accountId: string; amount: string; date: string }[]>;
}
export class Balances {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: BalanceRepository,
    private readonly ledger: LedgerRepository,
    private readonly accounts: AccountRepository,
    private readonly now: () => string,
    private readonly statements?: StatementReader,
  ) {}
  private async sources(session: string | undefined) {
    const balanceContext = await this.access.authorize(
      session,
      "balances:read",
    );
    const ledgerContext = await this.access.authorize(session, "ledger:read");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const [accounts, references, ledger] = await Promise.all([
      this.accounts.list(accountContext),
      this.repository.list(balanceContext),
      this.ledger.readLedger(ledgerContext),
    ]);
    const sources: BalanceSources = {
      accounts,
      references,
      entries: ledger.entries,
      rates: ledger.rates ?? [],
    };
    return { sources, ledgerContext };
  }
  async summaries(session: string | undefined): Promise<BalanceSummary[]> {
    const { sources, ledgerContext } = await this.sources(session);
    const statements =
      (await this.statements?.latestStatements(ledgerContext)) ?? [];
    return balanceSummaries(sources, statements, this.now().slice(0, 10));
  }
  /**
   * Calculated balances on past dates, for reports and series. One read serves every date, so a
   * long series costs the same connections as a single day.
   */
  async balancesOn(session: string | undefined, dates: readonly string[]) {
    return balancesOn((await this.sources(session)).sources, dates);
  }
  async summary(session: string | undefined, accountId: string) {
    const list = await this.summaries(session);
    const found = list.find((item) => item.accountId === accountId);
    if (!found) throw new ApplicationFailure("notFound");
    return found;
  }
  async history(session: string | undefined, accountId: string) {
    const context = await this.access.authorize(session, "balances:read");
    const reference = (await this.repository.list(context)).find(
      (item) => item.accountId === accountId,
    );
    return reference ? [...reference.history].reverse() : [];
  }
  /**
   * First balance of a connected account: what the bank reports now, less the movements known here.
   * It never replaces a reference that already exists.
   */
  async openConnected(
    session: string | undefined,
    accountId: string,
    current: string,
  ) {
    const context = await this.access.authorize(session, "balances:write");
    const { sources } = await this.sources(session);
    if (!sources.accounts.some((item) => item.id === accountId))
      throw new ApplicationFailure("notFound");
    if (sources.references.some((item) => item.accountId === accountId)) return;
    const today = this.now().slice(0, 10);
    // The bank's figure is today's: what is dated ahead is not in it yet.
    const own = sources.entries
      .filter((entry) => entry.status === "posted")
      .flatMap(legs)
      .filter((leg) => leg.accountId === accountId && leg.date <= today);
    await this.repository.change(context, (draft) =>
      setBalanceReference(
        draft,
        {
          accountId,
          version: null,
          date: own.map((leg) => leg.date).sort()[0] ?? today,
          amount: own
            .reduce((left, leg) => left.minus(leg.amount), new Money(current))
            .toFixed(2),
          note: "",
        },
        { now: this.now() },
      ),
    );
  }
  async setReference(
    session: string | undefined,
    accountId: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "balances:write");
    const parsed = referenceSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    if (!(await this.accounts.find(accountContext, accountId)))
      throw new ApplicationFailure("notFound");
    await this.repository.change(context, (draft) =>
      setBalanceReference(
        draft,
        { ...parsed.data, accountId },
        { now: this.now() },
      ),
    );
    return this.summary(session, accountId);
  }
}

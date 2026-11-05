import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import { day } from "@/modules/transactions/application/validation";
import { Money, legs } from "@/modules/transactions/domain/ledger";
import { toPresentation } from "@/modules/currencies/domain/fx";
import {
  balanceAt,
  summarizeBalance,
  type BalanceReference,
  type BalanceReferenceDetails,
  type BalanceSummary,
  type MovementLeg,
} from "../domain/balance";

export interface BalanceRepository {
  list(context: AccessContext): Promise<BalanceReference[]>;
  /** expectedVersion null means "no reference yet". Previous values are kept in history. */
  save(
    context: AccessContext,
    accountId: string,
    expectedVersion: number | null,
    details: BalanceReferenceDetails,
    recordedAt: string,
  ): Promise<BalanceReference>;
}

const signedMoney = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    const text = `${whole}.${fraction.padEnd(2, "0")}`;
    return text === "-0.00" ? "0.00" : text;
  });
export const referenceSchema = z
  .object({
    version: z.number().int().positive().nullable(),
    date: day,
    amount: signedMoney,
    note: z
      .string()
      .max(300)
      .trim()
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
  })
  .strict();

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
  private async movements(context: AccessContext) {
    const state = await this.ledger.readLedger(context);
    return {
      rates: state.rates ?? [],
      legs: state.entries.flatMap((entry): MovementLeg[] =>
        legs(entry).map((leg) => ({ ...leg, status: entry.status })),
      ),
    };
  }
  async summaries(session: string | undefined): Promise<BalanceSummary[]> {
    const balanceContext = await this.access.authorize(
      session,
      "balances:read",
    );
    const ledgerContext = await this.access.authorize(session, "ledger:read");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const [accounts, references, movements, statements] = await Promise.all([
      this.accounts.list(accountContext),
      this.repository.list(balanceContext),
      this.movements(ledgerContext),
      this.statements?.latestStatements(ledgerContext) ?? [],
    ]);
    const byAccount = new Map(references.map((item) => [item.accountId, item]));
    const today = this.now().slice(0, 10);
    return accounts.map((account) => {
      const reference = byAccount.get(account.id) ?? null;
      const summary = summarizeBalance(account.id, reference, movements.legs, {
        currency: account.currency,
        today,
        rates: movements.rates,
      });
      const statement = statements.find((s) => s.accountId === account.id);
      if (!statement) return summary;
      const calculated = balanceAt(
        reference,
        movements.legs,
        account.id,
        statement.date,
      );
      return {
        ...summary,
        // Both figures stay visible: the difference is explained, never silently replaced.
        statement: {
          amount: statement.amount,
          date: statement.date,
          difference:
            calculated === null
              ? null
              : new Money(statement.amount).minus(calculated).toFixed(2),
        },
      };
    });
  }
  /**
   * Calculated balances on past dates, for reports and series. A movement or reference posted after
   * a date does not count on it; an account without a reference by then stays null. One read serves
   * every date, so a long series costs the same connections as a single day.
   */
  async balancesOn(session: string | undefined, dates: readonly string[]) {
    const balanceContext = await this.access.authorize(
      session,
      "balances:read",
    );
    const ledgerContext = await this.access.authorize(session, "ledger:read");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = await this.accounts.list(accountContext);
    const references = await this.repository.list(balanceContext);
    const movements = await this.movements(ledgerContext);
    return new Map(
      dates.map((date) => [
        date,
        accounts.map((account) => {
          const reference =
            references.find((item) => item.accountId === account.id) ?? null;
          const balance = balanceAt(
            reference,
            movements.legs,
            account.id,
            date,
          );
          return {
            accountId: account.id,
            balance,
            currency: account.currency,
            presentation:
              balance === null
                ? null
                : toPresentation(
                    balance,
                    account.currency,
                    date,
                    movements.rates,
                  ).value,
          };
        }),
      ]),
    );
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
    const { version, ...details } = parsed.data;
    await this.repository.save(
      context,
      accountId,
      version,
      details,
      this.now(),
    );
    return this.summary(session, accountId);
  }
}

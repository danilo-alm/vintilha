import {
  toPresentation,
  type CurrencyCode,
  type FxRate,
} from "@/modules/currencies/domain/fx";
import { legs, type EntryDetails } from "@/modules/transactions/domain/ledger";
import {
  balanceAt,
  compareStatement,
  summarizeBalance,
  type BalanceReference,
  type BalanceSummary,
  type MovementLeg,
} from "../domain/balance";

type LegSource = Parameters<typeof legs>[0] &
  Pick<EntryDetails, "status"> &
  // Only what names a movement on the trail.
  Partial<Pick<EntryDetails, "description" | "payee">>;

/** What balances are calculated from: accounts, their references, movements and rates. */
export interface BalanceSources {
  accounts: readonly { id: string; currency: CurrencyCode }[];
  references: readonly BalanceReference[];
  entries: readonly LegSource[];
  rates: readonly FxRate[];
}

/** Each movement as the legs it books on accounts, with its status. */
export function movementLegs(entries: readonly LegSource[]): MovementLeg[] {
  return entries.flatMap((entry) =>
    legs(entry).map((leg) => ({ ...leg, status: entry.status })),
  );
}

/**
 * Balance of every account today, with the latest statement the user informed compared with the
 * calculated balance on that statement's date. Both figures stay visible: the difference is
 * explained, never silently replaced.
 */
export function balanceSummaries(
  sources: BalanceSources,
  statements: readonly { accountId: string; amount: string; date: string }[],
  today: string,
): BalanceSummary[] {
  const movements = movementLegs(sources.entries);
  const byAccount = new Map(
    sources.references.map((item) => [item.accountId, item]),
  );
  return sources.accounts.map((account) => {
    const reference = byAccount.get(account.id) ?? null;
    const summary = summarizeBalance(account.id, reference, movements, {
      currency: account.currency,
      today,
      rates: sources.rates,
    });
    const statement = statements.find((item) => item.accountId === account.id);
    if (!statement) return summary;
    return {
      ...summary,
      statement: compareStatement(
        { amount: statement.amount, date: statement.date },
        balanceAt(reference, movements, account.id, statement.date),
      ),
    };
  });
}

/**
 * Calculated balances on past dates, for reports and series. A movement or reference posted after
 * a date does not count on it; an account without a reference by then stays null.
 */
export function balancesOn(sources: BalanceSources, dates: readonly string[]) {
  const movements = movementLegs(sources.entries);
  return new Map(
    dates.map((date) => [
      date,
      sources.accounts.map((account) => {
        const reference =
          sources.references.find((item) => item.accountId === account.id) ??
          null;
        const balance = balanceAt(reference, movements, account.id, date);
        return {
          accountId: account.id,
          balance,
          currency: account.currency,
          presentation:
            balance === null
              ? null
              : toPresentation(balance, account.currency, date, sources.rates)
                  .value,
        };
      }),
    ]),
  );
}

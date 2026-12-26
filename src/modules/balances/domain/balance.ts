import { Money, type Leg } from "@/modules/transactions/domain/ledger";
import {
  toPresentation,
  type CurrencyCode,
  type FxRate,
} from "@/modules/currencies/domain/fx";

/** D-28: the reference is the balance immediately before the movements of its date. */
export interface BalanceReferenceDetails {
  date: string;
  /** Signed decimal with two places. Negative values represent overdrawn/owed balances. */
  amount: string;
  note: string;
}
export interface BalanceReferenceRevision extends BalanceReferenceDetails {
  version: number;
  recordedAt: string;
}
export interface BalanceReference extends BalanceReferenceDetails {
  accountId: string;
  version: number;
  recordedAt: string;
  history: BalanceReferenceRevision[];
}
/** Stored and synced shape: one reference per account, whose id is the account id. */
export interface StoredBalanceReference extends BalanceReferenceDetails {
  id: string;
  version: number;
  recordedAt: string;
  history: BalanceReferenceRevision[];
}
export interface BalancesState {
  references: StoredBalanceReference[];
}
export function toBalanceReference(
  item: StoredBalanceReference,
): BalanceReference {
  return {
    accountId: item.id,
    version: item.version,
    date: item.date,
    amount: item.amount,
    note: item.note,
    recordedAt: item.recordedAt,
    history: item.history,
  };
}
export interface BalanceSummary {
  accountId: string;
  status: "unavailable" | "calculated";
  reference: Omit<BalanceReference, "accountId" | "history"> | null;
  /** Calculated balance in the account's own currency; null when there is no reference. */
  balance: string | null;
  currency: CurrencyCode;
  /**
   * Balance in the presentation currency, for totals. Null when a foreign account has no known
   * rate: it is left out of totals and flagged, never added as if the currencies were equal.
   */
  presentation: string | null;
  /** Latest statement balance the user informed, compared with the calculated one (RF-01/04). */
  statement?: StatementComparison | null;
  /** Investments held in the account: when they have a value, it is the balance. */
  positions?: AccountPositions;
  movementsCounted: number;
  /** Posted movements before the reference date: not counted, they require review (D-28). */
  movementsBeforeReference: number;
  /** The opening balance that would count them and keep today's balance; only when there are any. */
  earlierOpening?: { date: string; amount: string };
  pendingCount: number;
  pendingAmount: string;
  latestMovement: string | null;
  /** Posted movements dated after today: they are expected and only count when their day comes. */
  aheadCount: number;
  aheadAmount: string;
}
/** What an account holds in investments, as the portfolio values it. */
export interface AccountPositions {
  count: number;
  /** Sum of the positions with a known price; null when none has one. */
  value: string | null;
  /** A position without a price stays out of the value. */
  partial: boolean;
}
/** The bank's figure next to the calculated one; neither replaces the other. */
export interface StatementComparison {
  amount: string;
  date: string;
  /** Statement minus calculated balance on the statement date; null without a reference then. */
  difference: string | null;
  /** Calculated balance on the statement date; null without a reference then. */
  calculated: string | null;
  /** How the statement relates to the calculated balance; null when it cannot be compared. */
  result: "matches" | "above" | "below" | null;
}
export interface MovementLeg extends Leg {
  status: "posted" | "pending";
}

export function summarizeBalance(
  accountId: string,
  reference: BalanceReference | null,
  movements: MovementLeg[],
  money: {
    currency: CurrencyCode;
    today: string;
    rates: readonly FxRate[];
  } = { currency: "BRL", today: "9999-12-31", rates: [] },
): BalanceSummary {
  const own = movements.filter((leg) => leg.accountId === accountId);
  const pending = own.filter((leg) => leg.status === "pending");
  const posted = own.filter((leg) => leg.status === "posted");
  const ahead = posted.filter((leg) => leg.date > money.today);
  const base = {
    accountId,
    currency: money.currency,
    pendingCount: pending.length,
    pendingAmount: pending
      .reduce((sum, leg) => sum.plus(leg.amount), new Money(0))
      .toFixed(2),
    latestMovement:
      posted.map((leg) => leg.date).sort((a, b) => b.localeCompare(a))[0] ??
      null,
    aheadCount: ahead.length,
    aheadAmount: ahead
      .reduce((sum, leg) => sum.plus(leg.amount), new Money(0))
      .toFixed(2),
  };
  if (!reference)
    return {
      ...base,
      status: "unavailable",
      reference: null,
      balance: null,
      presentation: null,
      movementsCounted: 0,
      movementsBeforeReference: posted.length - ahead.length,
    };
  const counted = posted.filter(
    (leg) => leg.date >= reference.date && leg.date <= money.today,
  );
  const before = posted.filter((leg) => leg.date < reference.date);
  const balance = counted
    .reduce((sum, leg) => sum.plus(leg.amount), new Money(reference.amount))
    .toFixed(2);
  return {
    ...base,
    status: "calculated",
    reference: {
      date: reference.date,
      amount: reference.amount,
      note: reference.note,
      version: reference.version,
      recordedAt: reference.recordedAt,
    },
    balance,
    presentation: toPresentation(
      balance,
      money.currency,
      money.today,
      money.rates,
    ).value,
    movementsCounted: counted.length,
    movementsBeforeReference: before.length,
    ...(before.length > 0 && {
      earlierOpening: {
        date: before.map((leg) => leg.date).sort()[0]!,
        amount: before
          .reduce(
            (sum, leg) => sum.minus(leg.amount),
            new Money(reference.amount),
          )
          .toFixed(2),
      },
    }),
  };
}

/** Calculated balance at the end of a day, for conciliation and historical series. */
export function balanceAt(
  reference: Pick<BalanceReference, "date" | "amount"> | null,
  movements: readonly MovementLeg[],
  accountId: string,
  date: string,
) {
  if (!reference || date < reference.date) return null;
  return movements
    .filter(
      (leg) =>
        leg.accountId === accountId &&
        leg.status === "posted" &&
        leg.date >= reference.date &&
        leg.date <= date,
    )
    .reduce((sum, leg) => sum.plus(leg.amount), new Money(reference.amount))
    .toFixed(2);
}

/** How the bank's figure relates to the calculated one, from their difference (bank − calculated). */
export function differenceResult(
  difference: string | null,
): "matches" | "above" | "below" | null {
  if (difference === null) return null;
  const value = new Money(difference);
  return value.isZero() ? "matches" : value.gt(0) ? "above" : "below";
}

/** Compares the statement with the calculated balance on the statement's date. */
export function compareStatement(
  statement: { amount: string; date: string },
  calculated: string | null,
): StatementComparison {
  if (calculated === null)
    return { ...statement, difference: null, calculated: null, result: null };
  const difference = new Money(statement.amount).minus(calculated).toFixed(2);
  return {
    ...statement,
    difference,
    calculated,
    result: differenceResult(difference),
  };
}

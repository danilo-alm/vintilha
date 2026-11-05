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
  statement?: {
    amount: string;
    date: string;
    difference: string | null;
  } | null;
  movementsCounted: number;
  /** Posted movements before the reference date: not counted, they require review (D-28). */
  movementsBeforeReference: number;
  pendingCount: number;
  pendingAmount: string;
  latestMovement: string | null;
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
  };
  if (!reference)
    return {
      ...base,
      status: "unavailable",
      reference: null,
      balance: null,
      presentation: null,
      movementsCounted: 0,
      movementsBeforeReference: posted.length,
    };
  const counted = posted.filter((leg) => leg.date >= reference.date);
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
    movementsBeforeReference: posted.length - counted.length,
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

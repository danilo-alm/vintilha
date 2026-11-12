import { Money } from "@/modules/transactions/domain/ledger";
import {
  me,
  obligationOpen,
  openAmount,
  personBalances,
} from "../domain/sharing";
import type { SharingState } from "../commands/sharing";

/** Balances with each person, direct debts and splits, newest first, with what remains open. */
export function sharingOverview(state: SharingState) {
  const { expenses, obligations } = state;
  return {
    balances: personBalances(expenses, obligations),
    obligations: [...obligations]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({ ...item, open: obligationOpen(item) })),
    expenses: [...expenses]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({
        ...item,
        /** Paid out of pocket versus the owner's own economic part: not the same number. */
        disbursed: item.paidBy === me ? item.total : "0.00",
        myShare: item.shares[me] ?? "0.00",
        open: item.people
          .filter((person) => person !== me)
          .map((person) => ({ person, amount: openAmount(item, person) }))
          .filter(({ amount: value }) => !new Money(value).isZero()),
      })),
  };
}

/** Who owes the owner, whom the owner owes, and the size of each side. */
export function balanceSides<B extends { balance: string }>(
  balances: readonly B[],
) {
  const owed = balances.filter((b) => new Money(b.balance).gt(0));
  const owing = balances.filter((b) => new Money(b.balance).lt(0));
  const totalOf = (list: readonly B[]) =>
    list
      .reduce((sum, b) => sum.plus(new Money(b.balance).abs()), new Money(0))
      .toFixed(2);
  return { owed, owing, owedTotal: totalOf(owed), owingTotal: totalOf(owing) };
}

/**
 * What is left to assign when a split is typed by amounts: positive when missing, negative when
 * over, null when the total or a value is not valid yet.
 */
export function splitRemaining(
  total: string | null,
  values: readonly string[],
) {
  if (total === null) return null;
  return values
    .reduce((rest, value) => rest.minus(value), new Money(total))
    .toFixed(2);
}

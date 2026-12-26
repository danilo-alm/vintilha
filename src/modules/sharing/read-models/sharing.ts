import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { Charge } from "@/modules/cards/domain/card";
import { Money, type Entry } from "@/modules/transactions/domain/ledger";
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

/**
 * One split or direct debt with what remains open, and the active BRL accounts a settlement can
 * use. Unknown item is `notFound`.
 */
export function sharingDetailPage(
  sources: {
    state: SharingState;
    accounts: readonly {
      id: string;
      nickname: string;
      currency: string;
      archived: boolean;
    }[];
    today: string;
  },
  id: string,
) {
  const overview = sharingOverview(sources.state);
  const expense = overview.expenses.find((item) => item.id === id);
  const obligation = overview.obligations.find((item) => item.id === id);
  if (!expense && !obligation) throw new ApplicationFailure("notFound");
  return {
    expense,
    obligation,
    accounts: sources.accounts
      .filter((account) => !account.archived && account.currency === "BRL")
      .map(({ id: accountId, nickname, currency, archived }) => ({
        id: accountId,
        nickname,
        currency,
        archived,
      })),
    today: sources.today,
  };
}

/** How far back the sharing screen offers expenses to link to a new split. */
export const linkableExpenseDays = 120;
/** At most this many recent expenses are offered to link. */
export const linkableExpenseLimit = 60;

/**
 * The sharing screen: balances by side, the people involved, the splits and direct debts (only
 * those with `person` when that person is known), the BRL accounts a settlement can use and the
 * recent BRL expenses not yet linked to a split. `recent` is the ledger's expense query from
 * {@link linkableExpenseDays} days ago.
 */
export function sharingPage(
  sources: {
    state: SharingState;
    accounts: readonly {
      id: string;
      nickname: string;
      currency: string;
      archived: boolean;
    }[];
    recent: readonly {
      id: string;
      date: string;
      description: string;
      amount: string;
      currency: string;
    }[];
    today: string;
    /** Where `splitId` is looked for: the whole history, not only the recent expenses. */
    entries?: readonly Pick<
      Entry,
      "id" | "kind" | "date" | "description" | "amount" | "currency"
    >[];
    charges?: readonly Pick<
      Charge,
      "id" | "kind" | "date" | "description" | "amount"
    >[];
  },
  requestedPerson: string | null = null,
  /** The expense or card purchase the person came to split. */
  splitId: string | null = null,
) {
  const overview = sharingOverview(sources.state);
  // Reimbursements are recorded in BRL, the currency of every split.
  const payable = sources.accounts
    .filter((account) => !account.archived && account.currency === "BRL")
    .map(({ id, nickname, currency, archived }) => ({
      id,
      nickname,
      currency,
      archived,
    }));
  const linked = new Set(overview.expenses.map((expense) => expense.entryId));
  const entries = sources.recent
    .filter((entry) => entry.currency === "BRL" && !linked.has(entry.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, linkableExpenseLimit)
    .map(({ id, date, description, amount }) => ({
      id,
      date,
      description,
      amount,
    }));
  const people = [
    ...new Set(
      [
        ...overview.expenses.flatMap((expense) => expense.people),
        ...overview.obligations.flatMap((item) => [item.debtor, item.creditor]),
      ].filter((person) => person !== me),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const person =
    requestedPerson !== null && people.includes(requestedPerson)
      ? requestedPerson
      : null;
  const spent = sources.entries?.find(
    ({ id, kind, currency }) =>
      id === splitId &&
      kind === "expense" &&
      currency === "BRL" &&
      !linked.has(id),
  );
  // Only a ledger entry is linked to a split; a card purchase lends what it says.
  const bought = sources.charges?.find(
    ({ id, kind }) => id === splitId && kind === "purchase",
  );
  const origin = spent ?? bought;
  return {
    ...balanceSides(overview.balances),
    start: origin
      ? {
          entryId: spent?.id ?? null,
          date: origin.date,
          description: origin.description,
          total: origin.amount,
        }
      : null,
    people,
    person,
    payable,
    entries,
    expenses: person
      ? overview.expenses.filter((expense) => expense.people.includes(person))
      : overview.expenses,
    obligations: person
      ? overview.obligations.filter(
          (item) => item.debtor === person || item.creditor === person,
        )
      : overview.obligations,
    today: sources.today,
  };
}

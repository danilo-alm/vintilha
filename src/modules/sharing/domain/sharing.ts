import { Money } from "@/modules/transactions/domain/ledger";

export const shareMethods = ["equal", "proportion", "amount"] as const;
/** Stable key for the owner of the space among the participants. */
export const me = "__me__";
export interface ShareInput {
  person: string;
  /** Weight for `proportion`, value for `amount`, ignored for `equal`. */
  value: string | null;
}
export interface Settlement {
  id: string;
  person: string;
  amount: string;
  date: string;
  /** Ledger reimbursement that settled this value. */
  entryId: string;
}
export interface SharedExpense {
  id: string;
  version: number;
  entryId: string | null;
  description: string;
  date: string;
  /** Total paid by `paidBy`, in BRL. */
  total: string;
  method: (typeof shareMethods)[number];
  paidBy: string;
  people: string[];
  /** Person → exact share. Always adds up to `total`. */
  shares: Record<string, string>;
  settlements: Settlement[];
}
/** A direct obligation, with no expense, split, or ledger movement at creation. */
export interface PersonalObligation {
  id: string;
  version: number;
  debtor: string;
  creditor: string;
  amount: string;
  date: string;
  description: string;
  settlements: Settlement[];
}
export function obligationPerson(item: PersonalObligation) {
  return item.debtor === me ? item.creditor : item.debtor;
}
export function obligationOpen(item: PersonalObligation) {
  return item.settlements
    .reduce(
      (open, payment) => open.minus(payment.amount),
      new Money(item.amount),
    )
    .toFixed(2);
}
const cents = (value: string | InstanceType<typeof Money>) =>
  BigInt(new Money(value).times(100).toFixed(0));
const fromCents = (value: bigint) =>
  `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
/** Exact in centavos: the remainder goes to the first participants, one centavo each. */
export function computeShares(
  total: string,
  method: SharedExpense["method"],
  inputs: readonly ShareInput[],
): Record<string, string> | null {
  const all = cents(total);
  if (
    !inputs.length ||
    new Set(inputs.map((i) => i.person)).size !== inputs.length
  )
    return null;
  if (method === "amount") {
    const values = inputs.map((i) => cents(i.value ?? "0"));
    if (values.reduce((a, b) => a + b, 0n) !== all) return null;
    return Object.fromEntries(
      inputs.map((input, index) => [input.person, fromCents(values[index]!)]),
    );
  }
  const weights =
    method === "equal"
      ? inputs.map(() => new Money(1))
      : inputs.map((i) => new Money(i.value ?? "0"));
  const sum = weights.reduce((a, b) => a.plus(b), new Money(0));
  if (sum.lte(0) || weights.some((weight) => weight.isNegative())) return null;
  const parts = weights.map((weight) =>
    BigInt(new Money(all.toString()).times(weight).div(sum).floor().toFixed(0)),
  );
  let rest = all - parts.reduce((a, b) => a + b, 0n);
  for (let i = 0; rest > 0n; i = (i + 1) % parts.length) {
    if (weights[i]!.isZero()) continue;
    parts[i]! += 1n;
    rest -= 1n;
  }
  return Object.fromEntries(
    inputs.map((input, index) => [input.person, fromCents(parts[index]!)]),
  );
}
/**
 * What is still open per person. Positive: they owe me. Negative: I owe them. A reimbursement only
 * settles this balance; it is neither income nor a reduction of the expense.
 */
export function personBalances(
  items: readonly SharedExpense[],
  obligations: readonly PersonalObligation[] = [],
) {
  const totals = new Map<string, InstanceType<typeof Money>>();
  const add = (person: string, value: InstanceType<typeof Money>) =>
    totals.set(person, (totals.get(person) ?? new Money(0)).plus(value));
  for (const item of items) {
    if (item.paidBy === me) {
      for (const [person, share] of Object.entries(item.shares))
        if (person !== me) add(person, new Money(share));
    } else {
      add(item.paidBy, new Money(item.shares[me] ?? "0").negated());
    }
    for (const settlement of item.settlements) {
      const value = new Money(settlement.amount);
      add(settlement.person, item.paidBy === me ? value.negated() : value);
    }
  }
  for (const item of obligations) {
    const open = new Money(obligationOpen(item));
    add(obligationPerson(item), item.creditor === me ? open : open.negated());
  }
  return [...totals.entries()]
    .map(([person, value]) => ({ person, balance: value.toFixed(2) }))
    .sort((a, b) => a.person.localeCompare(b.person));
}
export function openAmount(item: SharedExpense, person: string) {
  if (person === me) return "0.00";
  const owed =
    item.paidBy === me
      ? new Money(item.shares[person] ?? "0")
      : person === item.paidBy
        ? new Money(item.shares[me] ?? "0")
        : new Money(0);
  const settled = item.settlements
    .filter((settlement) => settlement.person === person)
    .reduce((sum, settlement) => sum.plus(settlement.amount), new Money(0));
  return owed.minus(settled).toFixed(2);
}

/**
 * Stored and synced shape of a split or debt: settlement metadata stays readable and their
 * values are kept apart, sealed with the other financial values (D-36).
 */
export type StoredSharing<T extends SharedExpense | PersonalObligation> = Omit<
  T,
  "settlements"
> & {
  settlements: Omit<Settlement, "amount">[];
  settlementAmounts: Record<string, string>;
};

export function storeSharing<T extends SharedExpense | PersonalObligation>(
  item: T,
): StoredSharing<T> {
  return {
    ...item,
    settlements: item.settlements.map(({ amount, ...metadata }) => {
      void amount;
      return metadata;
    }),
    settlementAmounts: Object.fromEntries(
      item.settlements.map((payment) => [payment.id, payment.amount]),
    ),
  };
}
export function openSharing<T extends SharedExpense | PersonalObligation>(
  item: StoredSharing<T>,
): T {
  const { settlementAmounts, ...rest } = item;
  return {
    ...rest,
    settlements: item.settlements.map((payment) => ({
      ...payment,
      // Existing splits stored the complete settlement in the envelope; continue to read them.
      amount: settlementAmounts?.[payment.id] ?? (payment as Settlement).amount,
    })),
  } as unknown as T;
}

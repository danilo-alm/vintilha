import {
  isCategorized,
  legs as entryLegs,
  type Entry,
  type EntryView,
  type Evidence,
} from "../domain/ledger";

type RowEntry = Pick<
  EntryView,
  | "id"
  | "kind"
  | "amount"
  | "currency"
  | "accountId"
  | "destinationAccountId"
  | "date"
  | "destinationDate"
  | "destinationAmount"
  | "destinationCurrency"
  | "direction"
>;

/**
 * What a row of the movements writes. A record seen from one of its accounts has the sign and the
 * date of that side; a transfer between two accounts in view has no sign, because nothing came in
 * or went out. The value is in reais, with the original beside it, or in its own currency when no
 * rate is known.
 */
function rowOf<T extends RowEntry>(entry: T, shown: readonly Evidence[]) {
  const sides = shown.length ? shown : entryLegs(entry);
  const side = sides.length === 1 ? sides[0] : undefined;
  const currency = side?.currency ?? entry.currency;
  const own =
    (side && "originalAmount" in side ? side.originalAmount : side?.amount) ??
    entry.amount;
  const foreign = currency !== "BRL";
  const converted =
    foreign && side && "rate" in side && side.rate ? side.amount : null;
  return {
    entry,
    date: side?.date ?? entry.date,
    accountIds: sides.map((leg) => leg.accountId),
    value: converted ?? own,
    currency: converted ? "BRL" : currency,
    original: converted ? { value: own.replace(/^-/u, ""), currency } : null,
    withoutRate: foreign && !converted && Boolean(side),
    /** Neither came in nor went out: both sides are in view. */
    neutral: !side,
  };
}

/** The records in the order received, each with its day and whether it opens that day. */
export function ledgerRows<T extends RowEntry>(
  entries: readonly T[],
  evidence: readonly Evidence[],
) {
  const sides = new Map<string, Evidence[]>();
  for (const leg of evidence)
    sides.set(leg.entryId, [...(sides.get(leg.entryId) ?? []), leg]);
  const rows = entries
    .map((entry) => rowOf(entry, sides.get(entry.id) ?? []))
    // The other side of a transfer may have its own date: a day is written once.
    .sort((a, b) => b.date.localeCompare(a.date));
  return rows.map((row, index) => ({
    ...row,
    opensDay: rows[index - 1]?.date !== row.date,
  }));
}

/** How many records of a list still ask for something. */
export function ledgerPending(
  entries: readonly Pick<
    Entry,
    "kind" | "status" | "cardPayment" | "categoryId" | "splits"
  >[],
) {
  return {
    pending: entries.filter((entry) => entry.status === "pending").length,
    uncategorized: entries.filter(
      (entry) =>
        (entry.kind === "income" || entry.kind === "expense") &&
        !entry.cardPayment &&
        !isCategorized(entry),
    ).length,
  };
}

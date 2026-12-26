import { addMonths, type Charge } from "@/modules/cards/domain/card";
import { chargeRefunds } from "@/modules/cards/read-models/cards";
import {
  toPresentation,
  type CurrencyCode,
} from "@/modules/currencies/domain/fx";
import {
  Money,
  normalized,
  type Entry,
  type EntryKind,
  type LedgerState,
} from "../domain/ledger";
import { shareOfLargest } from "../domain/shares";

type PayeeSources = Pick<LedgerState, "entries" | "rates"> & {
  charges: readonly Charge[];
};

/** One movement or card purchase of a payee. */
export interface PayeeRecord {
  id: string;
  source: "entry" | "charge";
  /** The account or the card it belongs to. */
  placeId: string;
  kind: Extract<EntryKind, "income" | "expense" | "reimbursement">;
  date: string;
  description: string;
  categoryId: string | null;
  /** Signed: money out is negative. A purchase comes without what was refunded. */
  amount: string;
  currency: CurrencyCode;
  /** In the presentation currency; null without a known rate, and then outside every total. */
  value: string | null;
  pending: boolean;
  /** An installment known alone: the purchase it belongs to has no known total. */
  isolated: boolean;
  /** As written on the record; empty when only the description names the payee. */
  payee: string;
  /** Written or corrected by the person, not as the bank sent it. */
  typed: boolean;
}

/** Own transfers, balance adjustments and invoice payments are not with anyone else. */
export const hasPayee = <T extends Pick<Entry, "kind" | "cardPayment">>(
  entry: T,
): entry is T & { kind: PayeeRecord["kind"] } =>
  !entry.cardPayment &&
  entry.kind !== "transfer" &&
  entry.kind !== "adjustment";

/** Whoever was paid or paid, from accounts and cards; a refund only lowers its purchase. */
function payeeRecords({ entries, charges, rates }: PayeeSources) {
  const records: PayeeRecord[] = [];
  for (const entry of entries) {
    if (!hasPayee(entry)) continue;
    const amount = new Money(entry.amount)
      .times(isOutflow(entry) ? -1 : 1)
      .toFixed(2);
    records.push({
      id: entry.id,
      source: "entry",
      placeId: entry.accountId,
      kind: entry.kind,
      date: entry.date,
      description: entry.description,
      categoryId: entry.categoryId,
      amount,
      currency: entry.currency,
      value: toPresentation(amount, entry.currency, entry.date, rates).value,
      pending: entry.status === "pending",
      isolated: false,
      payee: entry.payee,
      typed:
        entry.origin.type === "manual" ||
        entry.payee !== entry.origin.original.payee,
    });
  }
  const refunds = charges.filter((charge) => charge.refundOf);
  for (const charge of charges) {
    if (charge.kind !== "purchase") continue;
    const amount = new Money(chargeRefunds(refunds, charge).remaining)
      .negated()
      .toFixed(2);
    records.push({
      id: charge.id,
      source: "charge",
      placeId: charge.cardId,
      kind: "expense",
      date: charge.date,
      description: charge.description,
      categoryId: charge.categoryId,
      amount,
      currency: "BRL",
      value: amount,
      pending: false,
      isolated: charge.installmentNumber !== null,
      // A bank sends the name of the shop as the text of the purchase, and nothing else.
      payee: charge.merchant || (charge.externalId ? charge.description : ""),
      typed: !charge.externalId,
    });
  }
  return records;
}
const isOutflow = (entry: Pick<Entry, "kind" | "direction">) =>
  entry.kind === "expense" ||
  (entry.kind === "reimbursement" && entry.direction === "out");

const newestFirst = (a: PayeeRecord, b: PayeeRecord) =>
  b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

/**
 * Records by payee, newest first. Names that differ only in accents, case or spaces are the same
 * one. A record without a payee joins the one its description names, as in the movement detail.
 */
function payeeGroups(sources: PayeeSources) {
  const records = payeeRecords(sources).sort(newestFirst);
  const groups = new Map<string, PayeeRecord[]>();
  for (const record of records) {
    const key = normalized(record.payee);
    if (key && !groups.has(key)) groups.set(key, []);
  }
  for (const record of records)
    groups.get(normalized(record.payee || record.description))?.push(record);
  return groups;
}
/**
 * The records under a name. A purchase typed without a merchant is nobody's in the list of payees,
 * but its own page still finds the other ones with the same description.
 */
function recordsNamed(sources: PayeeSources, name: string) {
  const key = normalized(name);
  if (!key) return null;
  const group = payeeGroups(sources).get(key);
  if (group) return group;
  const described = payeeRecords(sources)
    .filter(
      ({ source, payee, description }) =>
        source === "charge" && !payee.trim() && normalized(description) === key,
    )
    .sort(newestFirst);
  return described.length ? described : null;
}
/** The latest spelling the person used, or else the latest one. */
function displayName(records: readonly PayeeRecord[]) {
  const named = records.filter((record) => record.payee.trim());
  const chosen = named.find((record) => record.typed) ?? named[0];
  return (chosen?.payee ?? records[0]!.description).trim();
}

export interface PayeeSuggestion {
  name: string;
  /** Category of the latest categorized record of each kind. */
  categories: { income: string | null; expense: string | null };
}

/** A name to offer while describing a movement; `payee` when it is somebody, not just a text. */
export interface DescriptionSuggestion extends PayeeSuggestion {
  payee: boolean;
}

const suggestion = (name: string, records: readonly PayeeRecord[]) => ({
  name,
  typed: records.some((record) => record.payee && record.typed),
  count: records.length,
  last: records[0]!.date,
  categories: {
    income: latestCategory(records, "income"),
    expense: latestCategory(records, "expense"),
  },
});
const bestFirst = (
  a: ReturnType<typeof suggestion>,
  b: ReturnType<typeof suggestion>,
) =>
  Number(b.typed) - Number(a.typed) ||
  b.count - a.count ||
  b.last.localeCompare(a.last) ||
  a.name.localeCompare(b.name);

/**
 * Every payee already used, best first: the ones the person wrote come before names that only a
 * bank sent, then the most used and the most recent.
 */
export function payeeSuggestions(sources: PayeeSources): PayeeSuggestion[] {
  return [...payeeGroups(sources).values()]
    .map((records) => suggestion(displayName(records), records))
    .sort(bestFirst)
    .map(({ name, categories }) => ({ name, categories }));
}

/**
 * The payees and, after them, what the person wrote on movements that name nobody. A text that
 * came from a bank is not offered: it says more about the bank than about the movement.
 */
export function descriptionSuggestions(
  sources: PayeeSources,
): DescriptionSuggestion[] {
  const payees = payeeSuggestions(sources);
  const taken = new Set(payees.map(({ name }) => normalized(name)));
  const described = new Map<string, PayeeRecord[]>();
  for (const record of payeeRecords(sources).sort(newestFirst)) {
    const key = normalized(record.description);
    if (record.payee.trim() || !record.typed || !key || taken.has(key))
      continue;
    described.set(key, [...(described.get(key) ?? []), record]);
  }
  return [
    ...payees.map((known) => ({ ...known, payee: true })),
    ...[...described.values()]
      .map((records) => suggestion(records[0]!.description.trim(), records))
      .sort(bestFirst)
      .map(({ name, categories }) => ({ name, categories, payee: false })),
  ];
}
const latestCategory = (
  records: readonly PayeeRecord[],
  kind: "income" | "expense",
) =>
  records.find((record) => record.kind === kind && record.categoryId)
    ?.categoryId ?? null;

/**
 * Suggestions for what is typed, in the order received: names that start with it, then names with a
 * word that does, then the rest that contain it. Nothing typed keeps them all; a name already
 * complete is not suggested again.
 */
export function matchingPayees<T extends Pick<PayeeSuggestion, "name">>(
  suggestions: readonly T[],
  text: string,
  limit = 6,
): T[] {
  const query = normalized(text);
  const ranks: T[][] = [[], [], []];
  for (const suggestion of suggestions) {
    const name = normalized(suggestion.name);
    if (!name.includes(query) || suggestion.name === text.trim()) continue;
    ranks[
      name.startsWith(query) ? 0 : name.includes(` ${query}`) ? 1 : 2
    ]!.push(suggestion);
  }
  return ranks.flat().slice(0, limit);
}

const sum = (values: readonly string[]) =>
  values.reduce((total, value) => total.plus(value), new Money(0)).toFixed(2);

/** Settled records with a known value; the others are listed but never added. */
const counted = (records: readonly PayeeRecord[]) =>
  records.flatMap((record) =>
    record.pending || record.isolated || record.value === null
      ? []
      : [{ ...record, value: record.value }],
  );

function payeeTotals(records: readonly PayeeRecord[]) {
  const values = (kind: PayeeRecord["kind"]) =>
    counted(records)
      .filter((record) => record.kind === kind)
      .map((record) => record.value);
  const totals = {
    spent: new Money(sum(values("expense"))).abs().toFixed(2),
    received: sum(values("income")),
    /** Signed. Neither spending nor income (RF-04/RF-13). */
    reimbursed: sum(values("reimbursement")),
  };
  const known = (["spent", "received", "reimbursed"] as const).filter(
    (key) => !new Money(totals[key]).isZero(),
  );
  return {
    ...totals,
    /** The totals worth showing, the main one first; spending when all of them are zero. */
    figures: known.length ? known : (["spent"] as const),
  };
}

/** Every payee with its totals, the largest spending first. */
export function payeesPage(sources: PayeeSources) {
  return [...payeeGroups(sources)]
    .map(([key, records]) => ({
      key,
      name: displayName(records),
      count: records.length,
      last: records[0]!.date,
      first: records.at(-1)!.date,
      ...payeeTotals(records),
    }))
    .sort(
      (a, b) =>
        new Money(b.spent).comparedTo(a.spent) ||
        new Money(b.received).comparedTo(a.received) ||
        a.name.localeCompare(b.name),
    );
}

type PayeeSummary = ReturnType<typeof payeesPage>[number];

/**
 * Whom the money went to and whom it came from, each with its own scale. Whoever has nothing in
 * either total, such as a pending record alone, stays with the first group.
 */
export function payeeRanking(payees: readonly PayeeSummary[]) {
  const side = (key: "spent" | "received", items: readonly PayeeSummary[]) => {
    const list = items
      .map((payee) => ({ ...payee, amount: payee[key] }))
      .sort((a, b) => new Money(b.amount).comparedTo(a.amount));
    const share = shareOfLargest(list);
    return {
      since: list.map(({ first }) => first).sort()[0] ?? null,
      items: list.map((payee) => ({ ...payee, share: share(payee.amount) })),
    };
  };
  const has = (value: string) => !new Money(value).isZero();
  return {
    out: side(
      "spent",
      payees.filter(({ spent, received }) => has(spent) || !has(received)),
    ),
    in: side(
      "received",
      payees.filter(({ received }) => has(received)),
    ),
  };
}

const shownMonths = 12;

/** The last months up to the latest one with a value; a month without any is zero, not missing. */
function payeeColumns(byMonth: ReadonlyMap<string, readonly PayeeRecord[]>) {
  const months = [...byMonth.keys()].sort();
  const last = months.at(-1);
  if (!last) return [];
  const start = addMonths(last, 1 - shownMonths);
  const first = months.find((month) => month >= start)!;
  const columns: { month: string; spent: string; received: string }[] = [];
  for (let month = first; month <= last; month = addMonths(month, 1)) {
    const { spent, received } = payeeTotals(byMonth.get(month) ?? []);
    columns.push({ month, spent, received });
  }
  return columns;
}

/** One payee: totals, its latest months and every record by month. Null when no record names it. */
export function payeeDetailPage(sources: PayeeSources, name: string) {
  const records = recordsNamed(sources, name);
  if (!records) return null;
  const added = counted(records);
  const byMonth = new Map<string, PayeeRecord[]>();
  for (const record of added) {
    const month = record.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), record]);
  }
  const every = new Map<string, PayeeRecord[]>();
  for (const record of records) {
    const month = record.date.slice(0, 7);
    every.set(month, [...(every.get(month) ?? []), record]);
  }
  const totals = payeeTotals(records);
  const main = totals.figures[0]!;
  const kind = { spent: "expense", received: "income", reimbursed: null }[main];
  const times = added.filter((record) => record.kind === kind).length;
  const places = new Set(records.map(({ placeId }) => placeId));
  const categories = new Set(records.map(({ categoryId }) => categoryId));
  return {
    name: displayName(records),
    ...totals,
    main,
    /** First day with a record. */
    since: records.at(-1)!.date,
    times,
    average: times > 1 ? new Money(totals[main]).div(times).toFixed(2) : null,
    columns: payeeColumns(byMonth),
    /** Every record by month, the newest first, with what the month adds up to, signed. */
    months: [...every].map(([month, items]) => ({
      month,
      net: sum(counted(items).map((record) => record.value)),
      records: items,
    })),
    /** The same on every record: said once, over the list. */
    placeId: places.size === 1 ? records[0]!.placeId : null,
    categoryId: categories.size === 1 ? records[0]!.categoryId : null,
    /** What the totals leave out, so the screen can say it. */
    left: {
      pending: records.filter((record) => record.pending).length,
      isolated: records.filter((record) => record.isolated).length,
      unconverted: records.filter(
        (record) => !record.pending && record.value === null,
      ).length,
    },
    records,
  };
}
export type PayeeDetail = NonNullable<ReturnType<typeof payeeDetailPage>>;

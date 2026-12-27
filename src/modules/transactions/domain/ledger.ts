import Decimal from "decimal.js";
import type { LabelIconKey, LabelType } from "./label-icon";
import {
  toPresentation,
  type CurrencyCode,
  type FxRate,
} from "@/modules/currencies/domain/fx";

// Independent precision; never mutate Decimal's global configuration.
export const Money = Decimal.clone({ precision: 40 });
export const kinds = [
  "income",
  "expense",
  "transfer",
  "adjustment",
  "reimbursement",
] as const;
export type EntryKind = (typeof kinds)[number];
export const statuses = ["posted", "pending"] as const;
/** One part of a divided entry. Parts always add up to the entry's amount. */
export interface EntrySplit {
  id: string;
  categoryId: string | null;
  amount: string;
  /** Free text used for a person or a project; never a separate identity. */
  note: string;
}
export interface EntryDetails {
  kind: EntryKind;
  amount: string;
  currency: CurrencyCode;
  accountId: string;
  destinationAccountId: string | null;
  date: string;
  destinationDate: string | null;
  description: string;
  payee: string;
  notes: string;
  categoryId: string | null;
  tagIds: string[];
  status: (typeof statuses)[number];
  /** Adjustments and reimbursements move money either way; other kinds have a fixed sign. */
  direction?: "in" | "out" | null;
  /** Amount received by the destination of a transfer between different currencies. */
  destinationAmount?: string | null;
  destinationCurrency?: CurrencyCode | null;
  /** When present the category lives in each part and `categoryId` stays null. */
  splits?: EntrySplit[] | null;
  /**
   * Set only by the cards module: this cash outflow settles a card invoice. It is cash movement,
   * never consumption, so summaries classify it with transfers instead of expenses.
   */
  cardPayment?: { cardId: string; cycle: string } | null;
}
export interface Revision {
  version: number;
  recordedAt: string;
  details: EntryDetails;
}
/** How the money moved, when the bank says it apart from the text. */
export const paymentMethods = ["pix", "boleto", "transfer", "debit"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export interface EntryOrigin {
  type: "manual" | "import" | "reconciliation";
  connectionId?: string;
  resourceId?: string;
  institutionId?: string;
  consultedAt?: string;
  recordedAt: string;
  /** As the source sent it; its description is the bank's own text. */
  original: EntryDetails;
  method?: PaymentMethod | null;
  /** Code the bank connection gave to the subject, before it became a category here. */
  bankCategory?: string;
  batchId?: string | null;
  /** Identifier given by the source (FITID) or the fingerprint of the imported line. */
  externalId?: string | null;
}
export interface Entry extends EntryDetails {
  id: string;
  tenantId: string;
  version: number;
  origin: EntryOrigin;
  history: Revision[];
  /** A conciliated record only changes after an explicit confirmation (RF-04). */
  reconciliationId?: string | null;
  /** Rule that last renamed or categorized this entry. Manual edits win and exempt it. */
  ruleId?: string | null;
  ruleExempt?: boolean;
  /** Snapshot of the second end when two lançamentos were associated as one transfer. */
  mergedEnd?: Omit<Entry, "tenantId"> | null;
  /** Original kind and fields of the first end, used to undo the association. */
  mergedFrom?: EntryDetails | null;
}
export type EntryView = Omit<Entry, "tenantId">;
export interface Label {
  id: string;
  name: string;
  type: LabelType;
  icon: LabelIconKey;
  parentId: string | null;
  version: number;
}
export interface RuleDetails {
  name: string;
  /** Case and accent insensitive, over the original description and the payee. */
  matchField: "description" | "payee" | "any";
  matchType: "contains" | "equals" | "startsWith";
  matchValue: string;
  accountId: string | null;
  setCategoryId: string | null;
  addTagIds: string[];
  /** Readable establishment name; the original description is always preserved. */
  renameTo: string | null;
  active: boolean;
  priority: number;
}
export interface Rule extends RuleDetails {
  id: string;
  version: number;
}
export interface SavedView {
  id: string;
  version: number;
  name: string;
  /** Readable criteria. The money bounds live in the encrypted part (D-36). */
  filters: Record<string, string | string[]>;
  min: string | null;
  max: string | null;
}
export interface BatchItem {
  entryId: string;
  before: {
    categoryId: string | null;
    tagIds: string[];
    payee: string;
    status: EntryDetails["status"];
  };
  versionAfter: number;
}
export interface BatchChange {
  id: string;
  version: number;
  recordedAt: string;
  items: BatchItem[];
  undoneAt: string | null;
}
export interface Dismissal {
  id: string;
  version: number;
  key: string;
  /** Hypothesis kept by the user ("keep both"); a later change of the data reopens it. */
  signature: string;
  recordedAt: string;
}
export interface Attachment {
  id: string;
  version: number;
  entryId: string;
  fileName: string;
  contentType: string;
  size: number;
  objectKey: string;
  recordedAt: string;
}
export interface Reconciliation {
  id: string;
  version: number;
  accountId: string;
  from: string;
  to: string;
  /** Balance on the bank's statement at the end of `to`. */
  statementBalance: string;
  status: "open" | "closed";
  note: string;
  createdAt: string;
  closedAt: string | null;
  adjustmentEntryId: string | null;
  /** Records conferred by this conciliation; they ask for confirmation before changing. */
  entryIds: string[];
}
export type ImportRowStatus = "imported" | "duplicate" | "skipped" | "rejected";
export interface ImportRow {
  line: number;
  raw: string[];
  date: string | null;
  /** Signed value as found in the file, normalized to two decimal places. */
  amount: string | null;
  description: string;
  payee: string;
  fingerprint: string | null;
  status: ImportRowStatus;
  reason: string | null;
  recordId: string | null;
}
export interface ImportBatch {
  id: string;
  version: number;
  target: { type: "account" | "card" | "operations"; id: string | null };
  format: "csv" | "ofx";
  fileName: string;
  recordedAt: string;
  options: Record<string, unknown>;
  counts: Record<ImportRowStatus, number>;
  rows: ImportRow[];
}
export interface LedgerState {
  reconciliations: Reconciliation[];
  imports: ImportBatch[];
  entries: Entry[];
  labels: Label[];
  requests: Record<string, { fingerprint: string; entryId: string }>;
  rules: Rule[];
  views: SavedView[];
  batches: BatchChange[];
  rates: FxRate[];
  dismissals: Dismissal[];
  attachments: Attachment[];
  /** Entries held, when storage loaded only some of them; absent when `entries` has them all. */
  entryCount?: () => number;
}
/** A removed entry as its tombstone keeps it, with the attachments that left together with it. */
export interface RemovedEntry {
  entry: Entry;
  attachments: Attachment[];
  removedAt: string;
}
export function emptyLedgerState(): LedgerState {
  return {
    entries: [],
    labels: [],
    requests: {},
    rules: [],
    views: [],
    batches: [],
    rates: [],
    dismissals: [],
    attachments: [],
    reconciliations: [],
    imports: [],
  };
}
export interface Leg {
  accountId: string;
  date: string;
  amount: string;
  currency: CurrencyCode;
}
export function legs(
  entry: Pick<
    EntryDetails,
    | "kind"
    | "amount"
    | "currency"
    | "accountId"
    | "destinationAccountId"
    | "date"
    | "destinationDate"
    | "direction"
    | "destinationAmount"
    | "destinationCurrency"
  >,
): Leg[] {
  const value = new Money(entry.amount);
  const currency = entry.currency;
  if (entry.kind === "transfer")
    return [
      {
        accountId: entry.accountId,
        date: entry.date,
        amount: value.negated().toFixed(2),
        currency,
      },
      {
        accountId: entry.destinationAccountId!,
        date: entry.destinationDate!,
        amount: new Money(entry.destinationAmount ?? value).toFixed(2),
        currency: entry.destinationCurrency ?? currency,
      },
    ];
  const outflow =
    entry.kind === "expense" ||
    ((entry.kind === "adjustment" || entry.kind === "reimbursement") &&
      entry.direction === "out");
  return [
    {
      accountId: entry.accountId,
      date: entry.date,
      amount: (outflow ? value.negated() : value).toFixed(2),
      currency,
    },
  ];
}
export function presentEntry(entry: Entry): EntryView {
  const { tenantId, ...view } = entry;
  void tenantId;
  return structuredClone(view);
}
/** Parts of an entry for category analysis; an undivided entry is a single part. */
export function entryParts(
  entry: Pick<EntryDetails, "splits" | "categoryId" | "amount">,
): { categoryId: string | null; amount: string }[] {
  return entry.splits?.length
    ? entry.splits.map(({ categoryId, amount }) => ({ categoryId, amount }))
    : [{ categoryId: entry.categoryId, amount: entry.amount }];
}
export function isCategorized(
  entry: Pick<EntryDetails, "splits" | "categoryId">,
) {
  return entry.splits?.length
    ? entry.splits.every((split) => split.categoryId !== null)
    : entry.categoryId !== null;
}
export interface Evidence {
  entryId: string;
  accountId: string;
  date: string;
  /** Value in the presentation currency; equal to `originalAmount` for BRL movements. */
  amount: string;
  kind: EntryKind;
  currency?: CurrencyCode;
  originalAmount?: string;
  rate?: string | null;
  /** Paying a card invoice: cash out, neither consumption nor a transfer between own accounts. */
  cardPayment?: true;
}
const isTransfer = (item: Evidence) =>
  item.kind === "transfer" && !item.cardPayment;
/** Transfers with a single leg in view: the other account or date is outside the selection. */
export function transferBoundaryOf(evidence: readonly Evidence[]) {
  return evidence.filter(
    (leg) =>
      isTransfer(leg) &&
      evidence.filter((other) => other.entryId === leg.entryId).length === 1,
  ).length;
}
export const metricKeys = [
  "income",
  "expense",
  "result",
  "transferIn",
  "transferOut",
  "cardPayment",
  "cashMovement",
] as const;
export type Metric = (typeof metricKeys)[number];
export function indicatorEvidence(
  evidence: Evidence[],
): Record<Metric, Evidence[]> {
  return {
    income: evidence.filter((item) => item.kind === "income"),
    expense: evidence.filter((item) => item.kind === "expense"),
    // Adjustments and reimbursements are cash, but neither earning nor consumption (RF-04/RF-13).
    result: evidence.filter(
      (item) => item.kind === "income" || item.kind === "expense",
    ),
    transferIn: evidence.filter(
      (item) => isTransfer(item) && new Money(item.amount).gt(0),
    ),
    transferOut: evidence.filter(
      (item) => isTransfer(item) && new Money(item.amount).lt(0),
    ),
    cardPayment: evidence.filter((item) => item.cardPayment),
    cashMovement: [...evidence],
  };
}
export function summarize(evidence: Evidence[]) {
  if (!evidence.length) return null;
  const breakdown = indicatorEvidence(evidence);
  const total = (key: Metric, absolute = false) =>
    breakdown[key]
      .reduce(
        (sum, item) =>
          sum.plus(absolute ? new Money(item.amount).abs() : item.amount),
        new Money(0),
      )
      .toFixed(2);
  return {
    income: total("income"),
    expense: total("expense", true),
    result: total("result"),
    transferIn: total("transferIn"),
    transferOut: total("transferOut", true),
    cardPayment: total("cardPayment", true),
    cashMovement: total("cashMovement"),
  };
}

/** Converts the legs of an entry; legs without a known rate are returned separately, never as zero. */
export function evidenceOf(
  entry: Entry,
  allowed: (leg: Leg) => boolean,
  rates: readonly FxRate[],
) {
  const known: Evidence[] = [];
  const unconverted: Evidence[] = [];
  for (const leg of legs(entry).filter(allowed)) {
    const converted = toPresentation(leg.amount, leg.currency, leg.date, rates);
    const base: Evidence = {
      entryId: entry.id,
      accountId: leg.accountId,
      date: leg.date,
      amount: converted.value ?? leg.amount,
      kind: entry.cardPayment ? "transfer" : entry.kind,
      currency: leg.currency,
      originalAmount: leg.amount,
      rate: converted.rate,
      ...(entry.cardPayment ? { cardPayment: true as const } : {}),
    };
    (converted.value === null ? unconverted : known).push(base);
  }
  return { known, unconverted };
}

// ---- rules ----
export function normalized(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}
export function ruleMatches(
  rule: RuleDetails,
  entry: Pick<EntryDetails, "description" | "payee" | "accountId">,
) {
  if (!rule.active) return false;
  if (rule.accountId && rule.accountId !== entry.accountId) return false;
  const expected = normalized(rule.matchValue);
  if (!expected) return false;
  const fields =
    rule.matchField === "any"
      ? [entry.description, entry.payee]
      : [entry[rule.matchField]];
  return fields.some((field) => {
    const value = normalized(field);
    if (rule.matchType === "equals") return value === expected;
    if (rule.matchType === "startsWith") return value.startsWith(expected);
    return value.includes(expected);
  });
}
/** First matching rule by priority. Transfers and card payments are outside categorization. */
/** The same line under either of its texts: the readable one or the one in the statement. */
export const sameText = (
  entry: Pick<Entry, "description" | "origin">,
  description: string,
  statement = description,
) =>
  [entry.description, entry.origin.original.description].some(
    (text) => text === description || text === statement,
  );
export function matchingRule<T extends RuleDetails>(
  rules: readonly T[],
  entry: Pick<
    EntryDetails,
    "description" | "payee" | "accountId" | "kind" | "cardPayment"
  >,
): T | undefined {
  if (entry.kind === "transfer" || entry.cardPayment) return undefined;
  return [...rules]
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name))
    .find((rule) => ruleMatches(rule, entry));
}
export function applyRule<T extends EntryDetails>(
  rule: RuleDetails,
  details: T,
) {
  return {
    ...details,
    categoryId:
      details.categoryId ??
      (details.splits?.length ? null : rule.setCategoryId),
    tagIds: [...new Set([...details.tagIds, ...rule.addTagIds])].slice(0, 20),
    payee: rule.renameTo ?? details.payee,
  };
}

// ---- own transfers ----
export interface TransferCandidate {
  outflowId: string;
  inflowId: string;
  amount: string;
  daysApart: number;
}
const dayNumber = (day: string) =>
  Math.round(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000);
/**
 * Possible ends of one own transfer: same value, different accounts, close dates. It is a hypothesis
 * shown for review; a Pix to a third party can look identical, so nothing is linked automatically.
 */
export function transferCandidates(
  entries: readonly Entry[],
  windowDays = 3,
): TransferCandidate[] {
  const open = entries.filter(
    (e) => !e.cardPayment && !e.reconciliationId && e.status === "posted",
  );
  // Only incomes within the window are compared: a pair is rare, and the history is long.
  const incomes = new Map<number, Entry[]>();
  for (const entry of open) {
    if (entry.kind !== "income") continue;
    const day = dayNumber(entry.date);
    const sameDay = incomes.get(day);
    if (sameDay) sameDay.push(entry);
    else incomes.set(day, [entry]);
  }
  const used = new Set<string>();
  const out: TransferCandidate[] = [];
  const expenses = open
    .filter((e) => e.kind === "expense")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  /** The closest date wins; the id settles a tie, so the answer never depends on the order. */
  const closest = (expense: Entry) => {
    const day = dayNumber(expense.date);
    for (let apart = 0; apart <= windowDays; apart++) {
      const [match] = (apart ? [day - apart, day + apart] : [day])
        .flatMap((near) => incomes.get(near) ?? [])
        .filter(
          (i) =>
            !used.has(i.id) &&
            i.accountId !== expense.accountId &&
            i.currency === expense.currency &&
            new Money(i.amount).eq(expense.amount),
        )
        .sort((a, b) => a.id.localeCompare(b.id));
      if (match) return match;
    }
  };
  for (const expense of expenses) {
    const match = closest(expense);
    if (!match) continue;
    used.add(match.id);
    out.push({
      outflowId: expense.id,
      inflowId: match.id,
      amount: new Money(expense.amount).toFixed(2),
      daysApart: Math.abs(dayNumber(match.date) - dayNumber(expense.date)),
    });
  }
  return out;
}
/** How a possible transfer is named in the review, where it can be dismissed. */
export const transferKey = (
  match: Pick<TransferCandidate, "outflowId" | "inflowId">,
) => `transfer:${match.outflowId}:${match.inflowId}`;
/** The possible transfers that still wait for an answer. */
export const openTransferCandidates = (
  state: Pick<LedgerState, "entries" | "dismissals">,
) => {
  const answered = new Set(state.dismissals.map(({ key }) => key));
  return transferCandidates(state.entries).filter(
    (match) => !answered.has(transferKey(match)),
  );
};

// ---- duplicates ----
export interface DuplicateCandidate {
  key: string;
  entryIds: string[];
  /** Same source line twice, or two real charges by the merchant: only the user can tell. */
  hypothesis: "ingestion" | "merchant";
}
const apartAtSource = (a: Entry, b: Entry) =>
  !!a.origin.externalId &&
  !!b.origin.externalId &&
  a.origin.externalId !== b.origin.externalId;
/**
 * Same account, value and establishment within two days. Two lines the bank itself tells apart are
 * only suspicious as charges of the same day. This never authorizes deleting records.
 */
export function duplicateCandidates(
  entries: readonly Entry[],
  windowDays = 2,
): DuplicateCandidate[] {
  const open = entries
    .filter((e) => e.kind !== "transfer" && !e.cardPayment)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const out: DuplicateCandidate[] = [];
  for (const [index, entry] of open.entries()) {
    if (seen.has(entry.id)) continue;
    const group = [entry];
    for (let next = index + 1; next < open.length; next++) {
      const other = open[next]!;
      if (dayNumber(other.date) - dayNumber(entry.date) > windowDays) break;
      if (
        !seen.has(other.id) &&
        other.accountId === entry.accountId &&
        other.kind === entry.kind &&
        new Money(other.amount).eq(entry.amount) &&
        (normalized(other.description) === normalized(entry.description) ||
          (!!normalized(entry.payee) &&
            normalized(other.payee) === normalized(entry.payee))) &&
        (!apartAtSource(entry, other) ||
          (entry.kind === "expense" && entry.date === other.date))
      )
        group.push(other);
    }
    if (group.length < 2) continue;
    group.forEach((item) => seen.add(item.id));
    const externalIds = group.map((item) => item.origin.externalId ?? null);
    const sameSource =
      externalIds.every((id) => id !== null) && new Set(externalIds).size === 1;
    const hasManual = group.some((item) => item.origin.type === "manual");
    out.push({
      key: `duplicate:${group.map((item) => item.id).join(":")}`,
      entryIds: group.map((item) => item.id),
      hypothesis: sameSource || hasManual ? "ingestion" : "merchant",
    });
  }
  return out;
}

// ---- merchants ----
export function topMerchants(
  entries: readonly Pick<
    EntryDetails,
    "kind" | "payee" | "description" | "amount" | "cardPayment" | "status"
  >[],
  limit = 5,
) {
  const totals = new Map<
    string,
    { name: string; amount: Decimal; count: number }
  >();
  for (const entry of entries) {
    if (
      entry.kind !== "expense" ||
      entry.cardPayment ||
      entry.status !== "posted"
    )
      continue;
    const name = entry.payee || entry.description;
    const key = normalized(name);
    const bucket = totals.get(key) ?? { name, amount: new Money(0), count: 0 };
    bucket.amount = bucket.amount.plus(entry.amount);
    bucket.count += 1;
    totals.set(key, bucket);
  }
  return [...totals.values()]
    .sort(
      (a, b) => b.amount.comparedTo(a.amount) || a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map((item) => ({
      name: item.name,
      amount: item.amount.toFixed(2),
      count: item.count,
    }));
}

/** The user-visible fields of an entry, without its bookkeeping. */
export function detailsOf(entry: Entry): EntryDetails {
  const {
    id,
    tenantId,
    version,
    origin,
    history,
    reconciliationId,
    ruleId,
    ruleExempt,
    mergedEnd,
    mergedFrom,
    ...details
  } = entry;
  void [id, tenantId, version, origin, history];
  void [reconciliationId, ruleId, ruleExempt, mergedEnd, mergedFrom];
  return details;
}

/**
 * Stored and synced shape of an entry. The readable part of a divided entry (category and note)
 * stays apart from the value of each part, which is sealed with the other values (D-36).
 */
export type EntryRecord = Omit<Entry, "tenantId" | "splits"> & {
  splits?: Omit<EntrySplit, "amount">[] | null;
  splitAmounts?: Record<string, string> | null;
};
export function entryToRecord({
  tenantId,
  splits,
  ...entry
}: Entry): EntryRecord {
  void tenantId;
  return {
    ...entry,
    splits:
      splits?.map(({ id, categoryId, note }) => ({ id, categoryId, note })) ??
      null,
    splitAmounts: splits
      ? Object.fromEntries(splits.map((part) => [part.id, part.amount]))
      : null,
  };
}
export function entryFromRecord(
  { splits, splitAmounts, ...entry }: EntryRecord,
  tenantId: string,
): Entry {
  return {
    ...entry,
    tenantId,
    splits:
      splits?.map((part) => ({
        ...part,
        amount: splitAmounts?.[part.id] ?? "0.00",
      })) ?? null,
  };
}

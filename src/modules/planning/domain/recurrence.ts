import { Money, normalized } from "@/modules/transactions/domain/ledger";
import {
  addDays,
  addMonthsClamped,
  daysBetween,
  isBusinessDay,
  nextBusinessDay,
} from "./calendar";

export const recurrenceUnits = ["day", "week", "month", "year"] as const;
export type RecurrenceUnit = (typeof recurrenceUnits)[number];
export interface RecurrenceDetails {
  name: string;
  kind: "income" | "expense";
  amount: string;
  /** Estimated amounts are projections; they never pretend to be the bank's figure. */
  amountType: "fixed" | "estimated";
  unit: RecurrenceUnit;
  interval: number;
  /** First occurrence; also the anchor of the day of the month. */
  startDate: string;
  endDate: string | null;
  accountId: string;
  categoryId: string | null;
  active: boolean;
}
export type Exception =
  | { date: string; action: "skip" }
  | { date: string; action: "override"; amount: string };
export interface Recurrence extends RecurrenceDetails {
  id: string;
  version: number;
  exceptions: Exception[];
  /** Occurrence date → ledger entry that realized it (always chosen by the user). */
  links: { date: string; entryId: string }[];
}
export interface Occurrence {
  recurrenceId: string;
  name: string;
  kind: "income" | "expense";
  /** Scheduled date. The effective debit may be later on non-business days. */
  date: string;
  effectiveDate: string;
  onBusinessDay: boolean;
  amount: string;
  amountType: "fixed" | "estimated";
  accountId: string;
  categoryId: string | null;
  status: "expected" | "realized" | "skipped";
  entryId: string | null;
  overridden: boolean;
}

/** Dates of the series between `from` and `to` inclusive, before exceptions and links. */
export function seriesDates(rec: RecurrenceDetails, from: string, to: string) {
  const out: string[] = [];
  const last = rec.endDate && rec.endDate < to ? rec.endDate : to;
  const anchorDay = Number(rec.startDate.slice(8, 10));
  const limit = 2000;
  for (let n = 0; n < limit; n++) {
    const date =
      rec.unit === "day"
        ? addDays(rec.startDate, n * rec.interval)
        : rec.unit === "week"
          ? addDays(rec.startDate, n * rec.interval * 7)
          : addMonthsClamped(
              rec.startDate,
              n * rec.interval * (rec.unit === "year" ? 12 : 1),
              anchorDay,
            );
    if (date > last) break;
    if (date >= from) out.push(date);
  }
  return out;
}
export function occurrences(
  rec: Recurrence,
  from: string,
  to: string,
): Occurrence[] {
  if (!rec.active) return [];
  return seriesDates(rec, from, to).map((date) => {
    const exception = rec.exceptions.find((item) => item.date === date);
    const link = rec.links.find((item) => item.date === date);
    const effectiveDate = isBusinessDay(date) ? date : nextBusinessDay(date);
    return {
      recurrenceId: rec.id,
      name: rec.name,
      kind: rec.kind,
      date,
      effectiveDate,
      onBusinessDay: effectiveDate === date,
      amount:
        exception?.action === "override"
          ? exception.amount
          : new Money(rec.amount).toFixed(2),
      amountType: rec.amountType,
      accountId: rec.accountId,
      categoryId: rec.categoryId,
      // A realized occurrence is never also expected: it is shown once, as paid.
      status: link
        ? "realized"
        : exception?.action === "skip"
          ? "skipped"
          : "expected",
      entryId: link?.entryId ?? null,
      overridden: exception?.action === "override",
    };
  });
}

/** Rough name comparison used only to raise hypotheses for review. */
const nameKey = (value: string) =>
  normalized(value)
    .replace(/[^a-z0-9 ]/gu, "")
    .trim();
export interface RecurrenceSignal {
  key: string;
  recurrenceId: string;
  type: "price" | "frequency";
  /** Latest realized value or observed gap; compared with what the series expects. */
  expected: string;
  observed: string;
}
/**
 * Changes visible in realized occurrences. Bank data cannot tell whether a service is used, so this
 * reports only that the value or the rhythm changed; the decision stays with the user.
 */
export function recurrenceSignals(
  recurrences: readonly Recurrence[],
  entries: readonly HistoryEntry[],
): RecurrenceSignal[] {
  const out: RecurrenceSignal[] = [];
  for (const rec of recurrences) {
    if (!rec.active) continue;
    const realized = rec.links
      .map((link) => entries.find((entry) => entry.id === link.entryId))
      .filter((entry): entry is HistoryEntry => !!entry)
      .sort((a, b) => a.date.localeCompare(b.date));
    const latest = realized.at(-1);
    if (
      latest &&
      rec.amountType === "fixed" &&
      new Money(latest.amount)
        .minus(rec.amount)
        .abs()
        .gt(new Money(rec.amount).times("0.02"))
    )
      out.push({
        key: `price:${rec.id}:${latest.id}`,
        recurrenceId: rec.id,
        type: "price",
        expected: new Money(rec.amount).toFixed(2),
        observed: new Money(latest.amount).toFixed(2),
      });
    if (rec.unit !== "month" || realized.length < 3) continue;
    const [a, b] = realized.slice(-2) as [HistoryEntry, HistoryEntry];
    const gap = daysBetween(a.date, b.date);
    const expected = rec.interval * 30;
    if (Math.abs(gap - expected) > 10)
      out.push({
        key: `frequency:${rec.id}:${b.id}`,
        recurrenceId: rec.id,
        type: "frequency",
        expected: String(expected),
        observed: String(gap),
      });
  }
  return out;
}
/** Two active series with close names or the same value: possibly the same subscription. */
export function similarRecurrences(recurrences: readonly Recurrence[]) {
  const active = recurrences.filter(
    (rec) => rec.active && rec.kind === "expense",
  );
  const out: {
    key: string;
    recurrenceIds: [string, string];
    reason: "name" | "amount";
  }[] = [];
  for (const [index, a] of active.entries())
    for (const b of active.slice(index + 1)) {
      const nameA = nameKey(a.name),
        nameB = nameKey(b.name);
      const sameName =
        !!nameA &&
        !!nameB &&
        (nameA === nameB || nameA.includes(nameB) || nameB.includes(nameA));
      const sameAmount =
        a.unit === b.unit &&
        a.interval === b.interval &&
        new Money(a.amount).eq(b.amount);
      if (sameName || sameAmount)
        out.push({
          key: `similar:${[a.id, b.id].sort().join(":")}`,
          recurrenceIds: [a.id, b.id],
          reason: sameName ? "name" : "amount",
        });
    }
  return out;
}

export interface HistoryEntry {
  id: string;
  kind: "income" | "expense" | "transfer";
  status: "posted" | "pending";
  date: string;
  amount: string;
  accountId: string;
  description: string;
  payee: string;
  cardPayment?: unknown;
}
export interface Suggestion {
  key: string;
  name: string;
  kind: "income" | "expense";
  accountId: string;
  amount: string;
  dayOfMonth: number;
  lastDate: string;
  count: number;
  /** Changes when the pattern changes, which lets a dismissed suggestion come back. */
  signature: string;
}
const normalize = (value: string) =>
  value
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
/**
 * Proposes monthly series from posted history: at least three entries with the same description
 * and account, roughly monthly apart and with similar amounts. It only proposes; nothing is
 * created and a dismissal is remembered by the pattern signature.
 */
export function suggestRecurrences(
  entries: HistoryEntry[],
  existing: Recurrence[],
  dismissed: { key: string; signature: string }[],
): Suggestion[] {
  const groups = new Map<string, HistoryEntry[]>();
  for (const entry of entries) {
    if (
      entry.status !== "posted" ||
      entry.kind === "transfer" ||
      entry.cardPayment
    )
      continue;
    const label = normalize(entry.payee || entry.description);
    if (!label) continue;
    const key = `${entry.kind}|${entry.accountId}|${label}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const result: Suggestion[] = [];
  for (const [key, group] of groups) {
    if (group.length < 3) continue;
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
    const gaps = sorted
      .slice(1)
      .map((e, i) => daysBetween(sorted[i]!.date, e.date));
    if (!gaps.every((gap) => gap >= 26 && gap <= 35)) continue;
    const amounts = sorted.map((e) => new Money(e.amount));
    const mean = amounts
      .reduce((s, v) => s.plus(v), new Money(0))
      .div(amounts.length);
    if (amounts.some((v) => v.minus(mean).abs().gt(mean.times("0.1"))))
      continue;
    const last = sorted.at(-1)!;
    const covered = existing.some(
      (rec) =>
        rec.accountId === last.accountId &&
        rec.kind === last.kind &&
        normalize(rec.name) === normalize(last.payee || last.description),
    );
    if (covered) continue;
    const day = Number(last.date.slice(8, 10));
    const signature = `${mean.toFixed(2)}|${day}|${sorted.length}`;
    if (
      dismissed.some((item) => item.key === key && item.signature === signature)
    )
      continue;
    result.push({
      key,
      name: last.payee || last.description,
      kind: last.kind as "income" | "expense",
      accountId: last.accountId,
      amount: mean.toFixed(2),
      dayOfMonth: day,
      lastDate: last.date,
      count: sorted.length,
      signature,
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
/** Posted entries near an expected occurrence: candidates to link, never linked automatically. */
export function linkCandidates(
  occurrence: Occurrence,
  entries: HistoryEntry[],
  windowDays = 5,
) {
  return entries
    .filter(
      (entry) =>
        entry.status === "posted" &&
        entry.kind === occurrence.kind &&
        entry.accountId === occurrence.accountId &&
        Math.abs(daysBetween(occurrence.date, entry.date)) <= windowDays,
    )
    .sort(
      (a, b) =>
        Math.abs(daysBetween(occurrence.date, a.date)) -
        Math.abs(daysBetween(occurrence.date, b.date)),
    );
}

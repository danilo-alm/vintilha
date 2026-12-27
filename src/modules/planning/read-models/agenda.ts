import type { AccountType } from "@/modules/accounts/domain/account";
import { bySize, type TrailEvent } from "@/modules/balances/read-models/trail";
import type { Card, Invoice } from "@/modules/cards/domain/card";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  addDays,
  bankHoliday,
  daysBetween,
  daysInMonthOf,
  nextBusinessDay,
  type BankHoliday,
} from "../domain/calendar";
import type { PendingMovement, DueInvoice } from "../domain/projection";
import type { Occurrence, Recurrence } from "../domain/recurrence";
import type { AgendaItem } from "./planning";

/** What a date on the agenda is about, with the names that the screen writes next to it. */
export interface AgendaLine extends AgendaItem {
  /** Account that pays or receives. */
  account: string | null;
  /** Bank of the card, for its logo. */
  institutionId: string | null;
  categoryId: string | null;
  /** The invoice that closes or is due, with what a payment needs. */
  invoice:
    | (Pick<Invoice, "cycle" | "due" | "outstanding" | "status"> & {
        card: Pick<Card, "id" | "nickname" | "institutionId" | "payAccountId">;
      })
    | null;
  /** The working day on which the invoice is really due. */
  invoiceDue: string | null;
  /** Why the money moves on another day. */
  movedBy: "weekend" | BankHoliday | null;
  /** When the invoice that is due closes, only where `joinClosings` put both in one line. */
  closes?: { date: string; state: "past" | "open" | "future" };
}

interface Names {
  accounts: readonly { id: string; nickname: string; type?: AccountType }[];
  cards: readonly { card: Card; invoices: readonly Invoice[] }[];
}

export function agendaLines(
  items: readonly AgendaItem[],
  { accounts, cards }: Names,
): AgendaLine[] {
  // In a day, what has to be paid comes before the invoice that only closes.
  const closes = ({ type }: AgendaItem) => Number(type === "invoice-closing");
  const ordered = [...items].sort(
    (a, b) =>
      a.effectiveDate.localeCompare(b.effectiveDate) || closes(a) - closes(b),
  );
  return ordered.map((item) => {
    const closing = item.type === "invoice-closing";
    const found =
      closing || item.type === "invoice-due"
        ? cards.find(({ card }) => card.id === item.refId)
        : undefined;
    const invoice = found?.invoices.find(
      (one) => (closing ? one.closing : one.due) === item.date,
    );
    return {
      ...item,
      account:
        accounts.find(({ id }) => id === item.occurrence?.accountId)
          ?.nickname ?? null,
      institutionId: found?.card.institutionId ?? null,
      categoryId: item.occurrence?.categoryId ?? null,
      invoiceDue: invoice ? nextBusinessDay(invoice.due) : null,
      invoice:
        found && invoice
          ? {
              cycle: invoice.cycle,
              due: invoice.due,
              outstanding: invoice.outstanding,
              status: invoice.status,
              card: {
                id: found.card.id,
                nickname: found.card.nickname,
                institutionId: found.card.institutionId,
                payAccountId: found.card.payAccountId,
              },
            }
          : null,
      movedBy: item.onBusinessDay
        ? null
        : (bankHoliday(item.date) ?? "weekend"),
    };
  });
}

/** Invoices whose due date passed and that are still owed: they come before everything else. */
export function overdueInvoices(
  cards: readonly { card: Card; invoices: readonly Invoice[] }[],
  today: string,
): AgendaItem[] {
  return cards
    .flatMap(({ card, invoices }) =>
      invoices
        .filter(
          (invoice) =>
            invoice.items.length > 0 &&
            invoice.due < today &&
            new Money(invoice.outstanding).gt(0),
        )
        .map((invoice) => ({
          type: "invoice-due" as const,
          date: invoice.due,
          effectiveDate: invoice.due,
          onBusinessDay: true,
          title: card.nickname,
          amount: invoice.outstanding,
          kind: "expense" as const,
          status: "overdue",
          refId: card.id,
        })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** What still comes in and goes out; what was already paid is no longer to come. */
export function agendaTotals(items: readonly AgendaItem[]) {
  const of = (kind: "income" | "expense") =>
    items
      .filter((item) => item.kind === kind && item.status !== "realized")
      .reduce((sum, item) => sum.plus(item.amount ?? 0), new Money(0))
      .toFixed(2);
  return { in: of("income"), out: of("expense") };
}

export interface AgendaSection<T extends AgendaItem = AgendaLine> {
  key: string;
  /** Last day, when the section ends before the next income. */
  until: string | null;
  month: string;
  /** Last day covered, when the range ends before the month does. */
  through: string | null;
  /** The largest income of the section. */
  income: string | null;
  in: string;
  out: string;
  items: T[];
}

/**
 * The agenda in the pieces a person thinks in: what is due before the next income, and then each
 * month. `eve` is the last day before that income; without it, only the months.
 */
export function agendaSections<T extends AgendaItem>(
  items: readonly T[],
  { to, eve }: { to: string; eve: string | null },
): AgendaSection<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key =
      eve && item.effectiveDate <= eve
        ? "first"
        : item.effectiveDate.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const monthEnd = (month: string) =>
    `${month}-${String(daysInMonthOf(Number(month.slice(0, 4)), Number(month.slice(5, 7)))).padStart(2, "0")}`;
  return [...groups].map(([key, list]) => {
    const month = key === "first" ? eve!.slice(0, 7) : key;
    const income = list
      .filter((item) => item.kind === "income")
      .sort((a, b) => new Money(b.amount ?? 0).cmp(a.amount ?? 0))[0];
    return {
      key,
      until: key === "first" ? eve : null,
      month,
      through:
        key !== "first" && to.startsWith(month) && to < monthEnd(month)
          ? to
          : null,
      income: income?.title ?? null,
      ...agendaTotals(list),
      items: list,
    };
  });
}

/**
 * The day an invoice closes goes to the line where the same invoice is due, wherever in the list it
 * is. A closing whose invoice is not listed (due after the range, or already paid) keeps its line.
 */
export function joinClosings(
  sections: readonly AgendaSection[],
  today: string,
): AgendaSection[] {
  const invoiceOf = (type: AgendaLine["type"], item: AgendaLine) =>
    item.type === type && item.invoice
      ? `${item.refId}|${item.invoice.cycle}`
      : null;
  const items = sections.flatMap((section) => section.items);
  const listed = new Set(items.map((item) => invoiceOf("invoice-due", item)));
  const closings = new Map<string, AgendaLine>();
  for (const item of items) {
    const key = invoiceOf("invoice-closing", item);
    if (key && listed.has(key)) closings.set(key, item);
  }
  return sections
    .map((section) => ({
      ...section,
      items: section.items.flatMap((item): AgendaLine[] => {
        if (closings.has(invoiceOf("invoice-closing", item) ?? "")) return [];
        const closing = closings.get(invoiceOf("invoice-due", item) ?? "");
        if (!closing) return [item];
        const state =
          closing.date < today
            ? "past"
            : closing.status === "future"
              ? "future"
              : "open";
        return [{ ...item, closes: { date: closing.date, state } }];
      }),
    }))
    .filter((section) => section.items.length > 0);
}

const monthly = (recurrence: Pick<Recurrence, "unit" | "interval">) =>
  recurrence.unit === "month" && recurrence.interval === 1;

/** The series in the two groups of the list, and what the monthly bills add up to. */
export function monthlySeries<
  T extends {
    recurrence: Pick<
      Recurrence,
      "unit" | "interval" | "kind" | "amount" | "active" | "endDate"
    >;
    next: unknown;
  },
>(items: readonly T[]) {
  const every = items.filter(
    ({ recurrence, next }) =>
      monthly(recurrence) && recurrence.active && next !== null,
  );
  const amount = ({ recurrence }: T) => new Money(recurrence.amount);
  every.sort(
    (a, b) =>
      Number(b.recurrence.kind === "income") -
        Number(a.recurrence.kind === "income") || amount(b).cmp(amount(a)),
  );
  const bills = every.filter(({ recurrence }) => recurrence.kind === "expense");
  return {
    monthly: every,
    others: items.filter((item) => !every.includes(item)),
    bills: bills.length
      ? bills
          .reduce((sum, item) => sum.plus(amount(item)), new Money(0))
          .toFixed(2)
      : null,
  };
}

export interface AheadStep {
  date: string;
  /** Place in the period, from 0 to 1. */
  at: number;
  value: string;
  kind: "today" | "income" | "low" | "expected" | "small" | "end";
  /** Name of the income of that day. */
  income: string | null;
  /** What the agenda expects on that day, the largest first. */
  events: readonly TrailEvent[];
}

/**
 * The accounts of daily use from today on, with what the agenda expects on each day: the same
 * sources as what is free to spend, without stopping at the next income and without the goals.
 */
export function trailAhead(
  start: { balance: string; accountIds: readonly string[] },
  sources: {
    occurrences: readonly Occurrence[];
    invoices: readonly DueInvoice[];
    pending: readonly PendingMovement[];
    cards?: readonly { id: string; institutionId: string | null }[];
  },
  { today, days }: { today: string; days: number },
): AheadStep[] {
  const end = addDays(today, days);
  const changes = new Map<string, InstanceType<typeof Money>>();
  const incomes = new Map<string, { name: string; amount: string }>();
  const events = new Map<string, TrailEvent[]>();
  const add = (
    date: string,
    amount: InstanceType<typeof Money>,
    event: Partial<TrailEvent> & Pick<TrailEvent, "kind">,
  ) => {
    if (date > end) return;
    const day = date < today ? today : date;
    changes.set(day, new Money(changes.get(day) ?? 0).plus(amount));
    events.set(day, [
      ...(events.get(day) ?? []),
      { name: null, institutionId: null, ...event, amount: amount.toFixed(2) },
    ]);
  };
  for (const occurrence of sources.occurrences) {
    if (
      occurrence.status !== "expected" ||
      occurrence.effectiveDate < today ||
      occurrence.effectiveDate > end
    )
      continue;
    const amount = new Money(occurrence.amount);
    // Money that arrives in another account is not in these ones.
    if (occurrence.kind === "income") {
      if (!start.accountIds.includes(occurrence.accountId)) continue;
      const known = incomes.get(occurrence.effectiveDate);
      if (!known || amount.gt(known.amount))
        incomes.set(occurrence.effectiveDate, {
          name: occurrence.name,
          amount: occurrence.amount,
        });
    }
    add(
      occurrence.effectiveDate,
      occurrence.kind === "income" ? amount : amount.negated(),
      {
        kind: occurrence.kind === "income" ? "income" : "bill",
        name: occurrence.name,
      },
    );
  }
  for (const invoice of sources.invoices)
    if (new Money(invoice.outstanding).gt(0))
      add(invoice.due, new Money(invoice.outstanding).negated(), {
        kind: "invoice",
        institutionId:
          sources.cards?.find(({ id }) => id === invoice.cardId)
            ?.institutionId ?? null,
      });
  // Both sides of an own transfer on one day move nothing here.
  const inside = (movement: PendingMovement) =>
    Boolean(movement.counterpartId) &&
    sources.pending.some(
      (other) =>
        start.accountIds.includes(other.accountId) &&
        other.accountId === movement.counterpartId &&
        other.counterpartId === movement.accountId &&
        other.date === movement.date &&
        new Money(other.amount).plus(movement.amount).isZero(),
    );
  for (const movement of sources.pending)
    if (start.accountIds.includes(movement.accountId) && !inside(movement)) {
      add(movement.date, new Money(movement.amount), {
        kind: movement.income ? "income" : "pending",
        name: movement.name ?? null,
      });
      const known = incomes.get(movement.date);
      if (
        movement.income &&
        movement.date <= end &&
        (!known || new Money(movement.amount).gt(known.amount))
      )
        incomes.set(movement.date, {
          name: movement.name ?? "",
          amount: movement.amount,
        });
    }
  let value = new Money(start.balance);
  const at = (date: string) => daysBetween(today, date) / Math.max(1, days);
  const steps = [...changes]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, change]) => {
      value = value.plus(change);
      return { date, at: at(date), value, change };
    });
  const values = [new Money(start.balance), ...steps.map((step) => step.value)];
  const span = Money.max(...values).minus(Money.min(...values));
  const firstIncome = [...incomes.keys()].sort()[0] ?? null;
  const before = steps.filter(({ date }) => !firstIncome || date < firstIncome);
  const low = before.length
    ? before.reduce((min, step) => (step.value.lte(min.value) ? step : min))
    : null;
  return [
    {
      date: today,
      at: 0,
      value: new Money(start.balance).toFixed(2),
      kind: "today",
      income: null,
      events: [],
    },
    ...steps.map((step): AheadStep => ({
      date: step.date,
      at: step.at,
      value: step.value.toFixed(2),
      income: incomes.get(step.date)?.name ?? null,
      events: (events.get(step.date) ?? []).sort(bySize),
      kind: incomes.has(step.date)
        ? "income"
        : step === low
          ? "low"
          : // Small bills bend the line without a mark, or the marks would hide it.
            step.change.abs().gte(span.times("0.2"))
            ? "expected"
            : "small",
    })),
    {
      date: end,
      at: 1,
      value: value.toFixed(2),
      kind: "end",
      income: null,
      events: [],
    },
  ];
}

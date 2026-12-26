import { Money } from "@/modules/transactions/domain/ledger";
import type { Charge, Invoice, ScheduledItem } from "../domain/card";
import { chargesInCategory } from "./cards";

/** How many statements the chart of a card shows at once, and where the one being read stands. */
export const shownInvoices = 12;
const before = 6;

export const obligationKinds: ReadonlySet<ScheduledItem["kind"]> = new Set([
  "financed-credit",
  "invoice-installment",
  "revolving",
] as const);

type PageInvoice = Pick<
  Invoice,
  "cycle" | "status" | "opening" | "closing" | "due" | "total" | "items"
>;
type PageCharge = Pick<
  Charge,
  | "id"
  | "kind"
  | "categoryId"
  | "date"
  | "merchant"
  | "description"
  | "amount"
  | "planGroupId"
>;

/** A line of the statement: what leaves is negative here, as in the rest of the app. */
export interface InvoiceLine {
  key: string;
  chargeId: string;
  kind: ScheduledItem["kind"];
  /** Of a debt of the card, which has no purchase behind it. */
  obligation: boolean;
  date: string | null;
  description: string;
  merchant: string;
  categoryId: string | null;
  value: string;
  number: number;
  of: number;
  /** Known alone: the other installments were never informed. */
  isolated: boolean;
  linked: boolean;
}

const negated = (amount: string) => new Money(amount).negated().toFixed(2);
const sum = (items: readonly Pick<ScheduledItem, "amount">[]) =>
  items
    .reduce((total, item) => total.plus(item.amount), new Money(0))
    .toFixed(2);

/** Which statements are drawn: around today, or around the one that was asked for beyond it. */
function shownWindow<T extends PageInvoice>(
  invoices: readonly T[],
  current: string | null,
  chosen: string,
) {
  const at = (cycle: string | null) =>
    invoices.findIndex((invoice) => invoice.cycle === cycle);
  const from = (index: number) =>
    Math.max(0, Math.min(index - before, invoices.length - shownInvoices));
  const start = from(Math.max(at(current), 0));
  const index = at(chosen);
  // At the edge of what is drawn, the drawing goes on from there.
  const inside = index > start && index < start + shownInvoices - 1;
  const first = inside || index === at(current) ? start : from(index);
  return invoices.slice(first, first + shownInvoices);
}

/**
 * One statement of a card and its neighbours: what was bought in the cycle, apart from the
 * installments of older purchases, so that the two add up to the total.
 */
export function invoicePage<I extends PageInvoice>(
  {
    invoices,
    charges,
    current,
  }: {
    invoices: readonly I[];
    charges: readonly PageCharge[];
    current: string | null;
  },
  asked: { cycle?: string; categoryId?: string },
) {
  const ordered = [...invoices].sort((a, b) => a.cycle.localeCompare(b.cycle));
  const invoice =
    ordered.find(({ cycle }) => cycle === asked.cycle) ??
    ordered.find(({ cycle }) => cycle === current) ??
    ordered.at(-1) ??
    null;
  const chargeById = new Map(charges.map((charge) => [charge.id, charge]));
  const line = (item: ScheduledItem): InvoiceLine => {
    const charge = chargeById.get(item.chargeId);
    return {
      key: `${item.chargeId}-${item.kind}-${item.number}`,
      chargeId: item.chargeId,
      kind: item.kind,
      obligation: obligationKinds.has(item.kind),
      date: item.date ?? null,
      description: item.description,
      merchant: charge?.merchant ?? "",
      categoryId: charge?.categoryId ?? null,
      value: negated(item.amount),
      number: item.number,
      of: item.of,
      isolated: !item.planned && item.of > 1,
      linked: !!charge?.planGroupId,
    };
  };
  const items = invoice?.items ?? [];
  const divided = items.filter(
    (item) => item.of > 1 && !obligationKinds.has(item.kind),
  );
  const single = items.filter((item) => !divided.includes(item));
  const inCategory = (lines: InvoiceLine[]) => {
    if (!asked.categoryId) return lines;
    const ids = new Set(
      chargesInCategory(charges, asked.categoryId).map(({ id }) => id),
    );
    return lines.filter(({ chargeId }) => ids.has(chargeId));
  };
  // The newest first; what has no day of its own, such as a financed balance, at the end.
  const purchases = inCategory(single.map(line)).sort((a, b) =>
    (b.date ?? "").localeCompare(a.date ?? ""),
  );
  const shownIds = new Set(purchases.map(({ key }) => key));
  return {
    invoice,
    columns: invoice ? shownWindow(ordered, current, invoice.cycle) : [],
    purchases,
    purchasesTotal: sum(
      single.filter((item) =>
        shownIds.has(`${item.chargeId}-${item.kind}-${item.number}`),
      ),
    ),
    /** Every installment, the largest first, whatever the category picked for the purchases. */
    installments: divided
      .map(line)
      .sort((a, b) => new Money(a.value).comparedTo(b.value)),
    installmentsTotal: sum(divided),
    /** What the purchases of this statement can be filtered by. */
    categoryIds: [
      ...new Set(
        single
          .filter((item) => item.kind === "purchase")
          .map((item) => chargeById.get(item.chargeId)?.categoryId ?? null),
      ),
    ],
  };
}

/** Everything the card has in a category, in any statement. */
export function categoryLines(
  charges: readonly (PageCharge &
    Pick<Charge, "installments" | "installmentNumber">)[],
  categoryId: string,
): InvoiceLine[] {
  return chargesInCategory(charges, categoryId).map((charge) => ({
    key: charge.id,
    chargeId: charge.id,
    kind: charge.kind,
    obligation: false,
    date: charge.date,
    description: charge.description,
    merchant: charge.merchant,
    categoryId: charge.categoryId,
    value: charge.kind === "refund" ? charge.amount : negated(charge.amount),
    number: charge.installmentNumber ?? 1,
    of: charge.installments,
    isolated: charge.installmentNumber !== null,
    linked: !!charge.planGroupId,
  }));
}

/** Where a purchase stands: which installment is the one of now, and what is left after it. */
export function chargeProgress(
  items: readonly Pick<ScheduledItem, "cycle" | "amount" | "number">[],
  invoices: readonly Pick<Invoice, "cycle" | "status" | "due">[],
) {
  const statement = new Map(
    invoices.map((invoice) => [invoice.cycle, invoice]),
  );
  const ordered = [...items].sort((a, b) => a.cycle.localeCompare(b.cycle));
  const waiting = ordered.filter(
    (item) => statement.get(item.cycle)?.status !== "paid",
  );
  const current = waiting[0] ?? null;
  return {
    /** The first one in a statement not fully paid; null when all of them are. */
    current: current?.number ?? null,
    cycle: current?.cycle ?? null,
    due: current ? (statement.get(current.cycle)?.due ?? null) : null,
    paidOn: current
      ? null
      : (statement.get(ordered.at(-1)?.cycle ?? "")?.due ?? null),
    amount: current?.amount ?? ordered.at(-1)?.amount ?? null,
    after: sum(waiting.slice(1)),
    items: ordered.map((item) => ({
      ...item,
      status: statement.get(item.cycle)?.status ?? null,
      due: statement.get(item.cycle)?.due ?? null,
      state:
        statement.get(item.cycle)?.status === "paid"
          ? ("done" as const)
          : item === current
            ? ("today" as const)
            : ("plan" as const),
    })),
  };
}

import { Money } from "@/modules/transactions/domain/ledger";
import {
  latestQuote,
  qty,
  type Declaration,
  type Income,
  type Quote,
} from "./portfolio";

export const operationTypes = ["buy", "sell"] as const;
export interface OperationDetails {
  assetId: string;
  accountId: string;
  type: (typeof operationTypes)[number];
  date: string;
  quantity: string;
  /** Price per unit. Derived from `grossTotal` when the person typed the traded total. */
  unitPrice: string;
  /**
   * Traded amount of a buy as written on the broker note (quantity × price, without costs), when
   * the person typed it instead of a unit price. It stays the reference: the rounded unit price
   * times the quantity may differ from it by fractions of a cent.
   */
  grossTotal?: string | null;
  /** Brokerage, fees and taxes of this operation. */
  costs: string;
  note: string;
  source: "manual" | "import";
}
export interface Operation extends OperationDetails {
  id: string;
  version: number;
  externalId?: string | null;
  /** The own transfer that paid for it, when the person said which account the money moved in. */
  cashEntryId?: string | null;
}
export const eventTypes = ["split", "reverse-split", "bonus"] as const;
export interface CorporateEventDetails {
  assetId: string;
  type: (typeof eventTypes)[number];
  date: string;
  /** `from` units become `to` units. 1→2 is a split; 10→1 a reverse split; 10→11 a 10% bonus. */
  factorFrom: string;
  factorTo: string;
  note: string;
}
export interface CorporateEvent extends CorporateEventDetails {
  id: string;
  version: number;
}
type Priced = Pick<OperationDetails, "quantity" | "unitPrice" | "grossTotal">;
/** Traded amount without costs: the typed total when there is one, else quantity × unit price. */
export function operationGross(op: Priced) {
  return op.grossTotal
    ? qty(op.grossTotal)
    : qty(op.quantity).times(op.unitPrice);
}
/** Unit price of a traded total: never includes costs, rounded half-even to the price scale. */
export function unitPriceOf(grossTotal: string, quantity: string) {
  return qty(grossTotal)
    .div(quantity)
    .toDecimalPlaces(6, Money.ROUND_HALF_EVEN)
    .toFixed();
}
export function operationTotal(
  op: Priced & Pick<OperationDetails, "type" | "costs">,
) {
  const gross = operationGross(op);
  return (
    op.type === "buy" ? gross.plus(op.costs) : gross.minus(op.costs)
  ).toFixed(2);
}
interface PositionStep {
  date: string;
  order: number;
  apply(state: { quantity: Money; cost: Money | null }): void;
}
type Money = InstanceType<typeof Money>;
const stepsFor = (
  operations: readonly Operation[],
  events: readonly CorporateEvent[],
  realized: { value: Money | null },
): PositionStep[] => [
  ...events.map((event): PositionStep => ({
    date: event.date,
    order: 0,
    // A split changes units, not money: the invested cost stays the same.
    apply(state) {
      state.quantity = state.quantity
        .times(event.factorTo)
        .div(event.factorFrom)
        .toDecimalPlaces(8);
    },
  })),
  ...operations.map((op): PositionStep => ({
    date: op.date,
    order: 1,
    apply(state) {
      const quantity = qty(op.quantity);
      if (op.type === "buy") {
        state.quantity = state.quantity.plus(quantity);
        if (state.cost) state.cost = state.cost.plus(operationTotal(op));
      } else {
        // Average cost; the part sold leaves the position and becomes a realized result.
        const share = state.quantity.isZero()
          ? new Money(0)
          : quantity.div(state.quantity);
        const sold = state.cost ? state.cost.times(share) : null;
        if (state.cost && sold) {
          state.cost = state.cost.minus(sold);
          if (realized.value)
            realized.value = realized.value.plus(
              new Money(operationTotal(op)).minus(sold),
            );
        } else realized.value = null;
        state.quantity = state.quantity.minus(quantity);
      }
    },
  })),
];
/**
 * Positions on a date as declarations, so the existing valuation keeps one path. A declaration is
 * the base; operations and events after it move the quantity. A later declaration overrides what
 * came before: a difference without an operation remains unexplained, never an invented purchase.
 */
export function positionsAt(
  declarations: readonly Declaration[],
  operations: readonly Operation[],
  events: readonly CorporateEvent[],
  date: string,
) {
  const keys = new Set([
    ...declarations.map((d) => `${d.accountId}|${d.assetId}`),
    ...operations.map((o) => `${o.accountId}|${o.assetId}`),
  ]);
  const out: Declaration[] = [];
  let realized = new Money(0) as Money | null;
  for (const key of keys) {
    const [accountId, assetId] = key.split("|") as [string, string];
    const own = declarations.filter(
      (d) =>
        d.accountId === accountId &&
        d.assetId === assetId &&
        d.effectiveDate <= date,
    );
    const base = [...own].sort((a, b) =>
      b.effectiveDate.localeCompare(a.effectiveDate),
    )[0];
    const holder: { value: Money | null } = { value: realized };
    const state = {
      quantity: new Money(0),
      cost: new Money(0) as Money | null,
    };
    const steps = [
      ...stepsFor(
        operations.filter(
          (o) =>
            o.accountId === accountId &&
            o.assetId === assetId &&
            o.date <= date,
        ),
        events.filter((e) => e.assetId === assetId && e.date <= date),
        holder,
      ),
      // A declaration states the position again. On its own date it comes last, as it always did,
      // and it only resets the position: sales made before it stay in the realized result.
      ...own.map((d): PositionStep => ({
        date: d.effectiveDate,
        order: 2,
        apply(current) {
          current.quantity = qty(d.quantity);
          current.cost = d.costTotal === null ? null : new Money(d.costTotal);
        },
      })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    for (const step of steps) step.apply(state);
    realized = holder.value;
    const moved =
      operations.some(
        (o) =>
          o.accountId === accountId &&
          o.assetId === assetId &&
          o.date <= date &&
          (!base || o.date > base.effectiveDate),
      ) ||
      (!!base &&
        events.some(
          (e) =>
            e.assetId === assetId &&
            e.date <= date &&
            e.date > base.effectiveDate,
        ));
    if (!base && !moved) continue;
    const firstDay =
      base?.effectiveDate ??
      operations
        .filter(
          (o) =>
            o.accountId === accountId &&
            o.assetId === assetId &&
            o.date <= date,
        )
        .map((o) => o.date)
        .sort()[0]!;
    out.push({
      ...(base ?? {
        id: `${accountId}:${assetId}`,
        version: 0,
        accountId,
        assetId,
        cause: "initial" as const,
        note: "",
        history: [],
      }),
      effectiveDate: firstDay,
      quantity: moved ? state.quantity.toString() : base!.quantity,
      costTotal: moved
        ? state.cost
          ? state.cost.toFixed(2)
          : null
        : (base?.costTotal ?? null),
    } as Declaration);
  }
  return {
    declarations: out,
    /** Result of sales over average cost; null when some sold position had no known cost. */
    realized: realized ? realized.toFixed(2) : null,
  };
}
export interface CashFlow {
  date: string;
  /** Negative: money into the investment. Positive: money received from it. */
  amount: string;
}
const yearFraction = (from: string, to: string) =>
  (new Date(`${to}T00:00:00Z`).getTime() -
    new Date(`${from}T00:00:00Z`).getTime()) /
  (365 * 86_400_000);
/**
 * Annualized internal rate of return by bisection, deterministic and without a starting guess.
 * Null when flows do not change sign or span no time: no rate exists, and none is invented.
 */
export function xirr(flows: readonly CashFlow[]): string | null {
  if (flows.length < 2) return null;
  const sorted = [...flows].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0]!.date;
  if (first === sorted.at(-1)!.date) return null;
  const values = sorted.map((flow) => ({
    t: yearFraction(first, flow.date),
    v: Number(flow.amount),
  }));
  if (!values.some((x) => x.v > 0) || !values.some((x) => x.v < 0)) return null;
  const npv = (rate: number) =>
    values.reduce((sum, x) => sum + x.v / (1 + rate) ** x.t, 0);
  let low = -0.9999,
    high = 10;
  let fLow = npv(low),
    fHigh = npv(high);
  while (fLow * fHigh > 0 && high < 1e6) {
    high *= 2;
    fHigh = npv(high);
  }
  if (fLow * fHigh > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) return mid.toFixed(6);
    if (fLow * fMid < 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }
  return ((low + high) / 2).toFixed(6);
}
export interface ValuationPoint {
  date: string;
  /** Portfolio value just before the flow of that date. */
  value: string;
  /** Net money added (positive) or withdrawn (negative) on that date. */
  flow: string;
}
/**
 * Time-weighted return: links the growth of each sub-period, cancelling the effect of when money
 * entered. Null when a period starts without value, because the growth cannot be measured.
 */
export function twr(points: readonly ValuationPoint[]): string | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  let growth = new Money(1);
  for (let i = 1; i < sorted.length; i++) {
    const start = new Money(sorted[i - 1]!.value).plus(sorted[i - 1]!.flow);
    if (start.lte(0)) return null;
    growth = growth.times(new Money(sorted[i]!.value).div(start));
  }
  return growth.minus(1).toDecimalPlaces(6).toFixed(6);
}
/** Flows of a set of operations and received incomes, plus the terminal value. */
export function performance(
  operations: readonly Operation[],
  incomes: readonly Income[],
  value: string | null,
  date: string,
) {
  const flows: CashFlow[] = [
    ...operations
      .filter((op) => op.date <= date)
      .map((op) => ({
        date: op.date,
        amount: new Money(operationTotal(op))
          .times(op.type === "buy" ? -1 : 1)
          .toFixed(2),
      })),
    ...incomes
      .filter((i) => i.status === "received" && i.date <= date && i.total)
      .map((i) => ({ date: i.date, amount: new Money(i.total!).toFixed(2) })),
  ];
  return {
    flows,
    xirr: value === null ? null : xirr([...flows, { date, amount: value }]),
  };
}
/** Portfolio value at each operation date, for TWR. Without a quote the point is unknown. */
export function valuationPoints(
  operations: readonly Operation[],
  declarations: readonly Declaration[],
  events: readonly CorporateEvent[],
  quotes: readonly Quote[],
  date: string,
): ValuationPoint[] | null {
  const dates = [
    ...new Set(operations.filter((o) => o.date <= date).map((o) => o.date)),
  ].sort();
  if (!dates.length) return null;
  const points: ValuationPoint[] = [];
  const valueOn = (day: string, cutoff: string) => {
    let total = new Money(0);
    for (const d of positionsAt(declarations, operations, events, cutoff)
      .declarations) {
      if (qty(d.quantity).isZero()) continue;
      const quote = latestQuote([...quotes], d.assetId, day);
      if (!quote) return null;
      total = total.plus(qty(d.quantity).times(quote.price));
    }
    return total;
  };
  const dayBefore = (day: string) => {
    const previous = new Date(`${day}T00:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous.toISOString().slice(0, 10);
  };
  for (const day of dates) {
    const value = valueOn(day, dayBefore(day));
    if (value === null) return null;
    const flow = operations
      .filter((o) => o.date === day)
      .reduce(
        (sum, op) =>
          sum.plus(operationGross(op).times(op.type === "buy" ? 1 : -1)),
        new Money(0),
      );
    points.push({ date: day, value: value.toFixed(2), flow: flow.toFixed(2) });
  }
  const end = valueOn(date, date);
  if (end === null) return null;
  points.push({ date, value: end.toFixed(2), flow: "0.00" });
  return points;
}
/** Known future installments of a debt, from what the user informed. No value is guessed. */
export function debtSchedule(
  debt: {
    installmentAmount: string;
    installmentsRemaining: number;
    nextDue: string;
  },
  limit = 120,
) {
  const [year, month, day] = debt.nextDue.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  return Array.from(
    { length: Math.min(debt.installmentsRemaining, limit) },
    (_, index) => {
      const lastDay = new Date(Date.UTC(year, month - 1 + index + 1, 0));
      const date = new Date(
        Date.UTC(year, month - 1 + index, Math.min(day, lastDay.getUTCDate())),
      );
      return {
        date: date.toISOString().slice(0, 10),
        amount: new Money(debt.installmentAmount).toFixed(2),
      };
    },
  );
}
/** When the last remaining installment is due. */
export const lastInstallmentDate = (debt: Parameters<typeof debtSchedule>[0]) =>
  debtSchedule(debt, debt.installmentsRemaining).at(-1)!.date;

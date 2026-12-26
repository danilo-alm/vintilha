import { Money, type Evidence, type Metric } from "../domain/ledger";
import { shareOfLargest } from "../domain/shares";

/** Totals said without a sign, because their name already tells the direction. */
const unsigned: readonly Metric[] = ["expense", "transferOut", "cardPayment"];

const totalOf = (legs: readonly Evidence[], metric: Metric) => {
  const total = legs.reduce(
    (sum, { amount }) => sum.plus(amount),
    new Money(0),
  );
  return (unsigned.includes(metric) ? total.abs() : total).toFixed(2);
};

/** What makes up a total, month by month, the newest first, each on the scale of the largest. */
export function evidenceMonths(legs: readonly Evidence[], metric: Metric) {
  const byMonth = new Map<string, Evidence[]>();
  for (const leg of legs) {
    const month = leg.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), leg]);
  }
  const months = [...byMonth]
    .map(([month, items]) => ({
      month,
      legs: items,
      amount: totalOf(items, metric),
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
  const share = shareOfLargest(months);
  return {
    total: totalOf(legs, metric),
    accounts: new Set(legs.map(({ accountId }) => accountId)).size,
    months: months.map((item) => ({ ...item, share: share(item.amount) })),
  };
}

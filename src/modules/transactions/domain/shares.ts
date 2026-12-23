import type Decimal from "decimal.js";
import { Money } from "./ledger";

/**
 * Graphic scale only: percentages that give a bar its size. They never become an amount, and an
 * absent or negative part has no size of its own (its value is still written next to the bar).
 */
const percent = (part: Decimal, whole: Decimal) =>
  whole.gt(0) ? part.div(whole).times(100).toNumber() : 0;
const size = (value: string | null | undefined): Decimal =>
  value && new Money(value).gt(0) ? new Money(value) : new Money(0);

/** Share of each part in `whole`, or in the sum of the parts. Parts over the whole fill it. */
export function sharesOf<K extends string>(
  parts: Readonly<Record<K, string | null>>,
  whole?: string,
): Record<K, number> {
  const entries = Object.entries(parts) as [K, string | null][];
  const sum = entries.reduce(
    (total, [, value]) => total.plus(size(value)),
    new Money(0) as Decimal,
  );
  const base = Money.max(sum, size(whole));
  return Object.fromEntries(
    entries.map(([key, value]) => [key, percent(size(value), base)]),
  ) as Record<K, number>;
}

/** Width of each bar as a share of the largest one, by absolute size. */
export function shareOfLargest(items: readonly { amount: string }[]) {
  const largest = items.reduce(
    (max, item) => Money.max(max, new Money(item.amount).abs()),
    new Money(0) as Decimal,
  );
  return (amount: string) => percent(new Money(amount).abs(), largest);
}

/** Income and expenses on one scale, so that their bars can be compared. */
export function flowShares(
  totals: { income: string; expense: string } | null | undefined,
) {
  if (!totals) return null;
  const scale = shareOfLargest([
    { amount: totals.income },
    { amount: totals.expense },
  ]);
  return { income: scale(totals.income), expense: scale(totals.expense) };
}

export interface CascadeStep<K extends string> {
  key: K;
  /** Signed: what comes in is positive. */
  amount: string;
}
export interface CascadeBar {
  /** Left edge and width, in percent of the drawing. */
  start: number;
  width: number;
}
/**
 * The path from a balance to another: each step starts where the previous one ended. The drawing
 * goes from the lowest to the highest point and always includes zero.
 */
export function cascade<K extends string>(
  from: string,
  steps: readonly CascadeStep<K>[],
) {
  const points: Decimal[] = [new Money(from)];
  for (const step of steps) points.push(points.at(-1)!.plus(step.amount));
  const low = Money.min(0, ...points);
  const high = Money.max(0, ...points);
  const range = high.minus(low);
  const at = (point: Decimal) => percent(point.minus(low), range);
  const bar = (a: Decimal, b: Decimal): CascadeBar => ({
    start: at(Money.min(a, b)),
    width: percent(a.minus(b).abs(), range),
  });
  return {
    zero: at(new Money(0)),
    from: bar(new Money(0), points[0]!),
    steps: steps.map((step, index) => ({
      ...step,
      ...bar(points[index]!, points[index + 1]!),
    })),
    to: bar(new Money(0), points.at(-1)!),
  };
}

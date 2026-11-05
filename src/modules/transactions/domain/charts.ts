import { Money, type Evidence } from "./ledger";

export interface MonthlyMovements {
  month: string;
  income: string;
  expense: string;
  incomeIds: string[];
  expenseIds: string[];
}
export interface CategoryExpense {
  categoryId: string | null;
  name: string | null;
  amount: string;
  entryIds: string[];
}

/** Exact financial aggregates. Missing months are not manufactured as zero. */
export function movementCharts(
  evidence: Evidence[],
  categories: ReadonlyMap<
    string,
    { categoryId: string | null; name: string | null }
  >,
  /** Divided entries: each part counts in its own category, proportionally to the converted leg. */
  parts: ReadonlyMap<
    string,
    { categoryId: string | null; name: string | null; share: string }[]
  > = new Map(),
) {
  const months = new Map<string, MonthlyMovements>();
  const expenses = new Map<string | null, CategoryExpense>();
  for (const leg of evidence) {
    if (leg.kind !== "income" && leg.kind !== "expense") continue;
    const month = leg.date.slice(0, 7);
    const point = months.get(month) ?? {
      month,
      income: "0.00",
      expense: "0.00",
      incomeIds: [],
      expenseIds: [],
    };
    const value = new Money(leg.amount).abs();
    if (leg.kind === "income") {
      point.income = new Money(point.income).plus(value).toFixed(2);
      point.incomeIds.push(leg.entryId);
    } else {
      point.expense = new Money(point.expense).plus(value).toFixed(2);
      point.expenseIds.push(leg.entryId);
      const pieces = parts.get(leg.entryId) ?? [
        {
          ...(categories.get(leg.entryId) ?? { categoryId: null, name: null }),
          share: "1",
        },
      ];
      let remaining = value;
      pieces.forEach((piece, index) => {
        // The last part takes the remainder, so the parts always add up to the leg.
        const part =
          index === pieces.length - 1
            ? remaining
            : value.times(piece.share).toDecimalPlaces(2);
        remaining = remaining.minus(part);
        const bucket = expenses.get(piece.categoryId) ?? {
          categoryId: piece.categoryId,
          name: piece.name,
          amount: "0.00",
          entryIds: [],
        };
        bucket.amount = new Money(bucket.amount).plus(part).toFixed(2);
        bucket.entryIds.push(leg.entryId);
        expenses.set(piece.categoryId, bucket);
      });
    }
    months.set(month, point);
  }
  return {
    monthly: [...months.values()].sort((a, b) =>
      a.month.localeCompare(b.month),
    ),
    categories: [...expenses.values()].sort(
      (a, b) =>
        new Money(b.amount).comparedTo(a.amount) ||
        (a.categoryId ?? "").localeCompare(b.categoryId ?? ""),
    ),
  };
}

import { sharesOf } from "@/modules/transactions/domain/shares";
import { subtree } from "@/modules/transactions/domain/categories";
import { Money } from "@/modules/transactions/domain/ledger";
import { budgetMonth, type Budget, type BudgetFacts } from "../domain/budget";
import { daysInMonthOf } from "../domain/calendar";
import type { GoalDetails, GoalProgress } from "../domain/goal";
import type { ProjectionMovement } from "../domain/projection";

type Label = { id: string; name: string };

/** Where today is within a month: only the month in progress has a mark. */
export function monthPlace(month: string, today: string) {
  if (!today.startsWith(month)) return null;
  const day = Number(today.slice(8, 10));
  const days = daysInMonthOf(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)),
  );
  return { day, days, share: (day / days) * 100 };
}

/**
 * What was spent in the month outside every category limit, with the categories it went to, the
 * largest first. Each expense counts once, in its own category.
 */
export function withoutLimit(
  budgets: readonly Pick<Budget, "categoryId" | "archived" | "cardBase">[],
  categories: readonly Label[],
  month: string,
  facts: BudgetFacts,
) {
  const active = budgets.filter((budget) => !budget.archived);
  const covered = new Set(
    active.flatMap(({ categoryId }) =>
      categoryId ? [...subtree(categoryId, facts.parents)] : [],
    ),
  );
  const cardBase =
    active.find(({ categoryId }) => categoryId === null)?.cardBase ??
    "commitments";
  // Without the tree, a scope is the category alone.
  const alone = { ...facts, parents: new Map<string, string | null>() };
  const spent = (categoryId: string) =>
    new Money(
      budgetMonth(
        {
          id: categoryId,
          version: 0,
          name: "",
          categoryId,
          limit: "0",
          startMonth: month,
          carryOver: "reset",
          cardBase,
          alertPercent: 100,
          archived: false,
        },
        month,
        alone,
      ).realized,
    );
  const items = categories
    .filter(({ id }) => !covered.has(id))
    .map(({ id, name }) => ({ id, name, spent: spent(id) }))
    .filter((item) => item.spent.gt(0))
    .sort((a, b) => b.spent.cmp(a.spent));
  return items.length
    ? {
        categories: items.map(({ id, name }) => ({ id, name })),
        total: items
          .reduce((sum, item) => sum.plus(item.spent), new Money(0))
          .toFixed(2),
      }
    : null;
}

/** Limits that no envelope covers yet: a first envelope can start from one of them. */
export function envelopeIdeas(
  budgets: readonly Pick<
    Budget,
    "id" | "name" | "categoryId" | "limit" | "archived"
  >[],
  envelopes: readonly { categoryIds: readonly string[]; archived: boolean }[],
  count = 4,
) {
  const used = new Set(
    envelopes
      .filter((envelope) => !envelope.archived)
      .flatMap((envelope) => envelope.categoryIds),
  );
  return budgets
    .flatMap((budget) =>
      !budget.archived && budget.categoryId && !used.has(budget.categoryId)
        ? [
            {
              id: budget.id,
              name: budget.name,
              categoryId: budget.categoryId,
              limit: budget.limit,
            },
          ]
        : [],
    )
    .sort((a, b) => new Money(b.limit).cmp(a.limit))
    .slice(0, count);
}

/** The goals from the nearest date to the farthest; the ones without a date come last. */
export const byDeadline = <
  T extends { goal: Pick<GoalDetails, "deadline" | "priority" | "name"> },
>(
  items: readonly T[],
) =>
  [...items].sort(
    (a, b) =>
      (a.goal.deadline ?? "9999").localeCompare(b.goal.deadline ?? "9999") ||
      a.goal.priority - b.goal.priority ||
      a.goal.name.localeCompare(b.goal.name),
  );

/** What all the goals with a date ask for each month; null when none asks. */
export function neededPerMonth(
  items: readonly {
    goal: { status: string };
    progress: Pick<GoalProgress, "monthlyNeeded">;
  }[],
) {
  const total = items
    .filter(({ goal }) => goal.status === "active")
    .reduce(
      (sum, { progress }) => sum.plus(progress.monthlyNeeded ?? 0),
      new Money(0),
    );
  return total.gt(0) ? total.toFixed(2) : null;
}

/** More lines than this stop being read one by one. */
const listed = 8;

export interface ProjectionLine {
  key: string;
  kind: ProjectionMovement["kind"];
  refId: string | null;
  name: string | null;
  /** Null when the line adds up several dates. */
  date: string | null;
  count: number;
  amount: string;
}

const signed = (amount: string) => (amount.startsWith("-") ? "out" : "in");
const line = (
  key: string,
  items: readonly ProjectionMovement[],
  whole: boolean,
): ProjectionLine => ({
  key,
  kind: items[0]!.kind,
  refId: whole ? null : items[0]!.refId,
  name: whole ? null : items[0]!.name,
  date: items.length === 1 ? items[0]!.date : null,
  count: items.length,
  amount: items
    .reduce((sum, item) => sum.plus(item.amount), new Money(0))
    .toFixed(2),
});

/**
 * The account from what there is to what is left, in lines that can be read: each movement, or each
 * series and card when there are several of them, or only the kinds in a long period. What comes in
 * is written first. The lines always add up to the same total.
 */
export function projectionLines(
  movements: readonly ProjectionMovement[],
): ProjectionLine[] {
  const group = (
    keyOf: (item: ProjectionMovement, index: number) => string,
    whole = false,
  ) => {
    const groups = new Map<string, ProjectionMovement[]>();
    movements.forEach((item, index) => {
      const key = keyOf(item, index);
      groups.set(key, [...(groups.get(key) ?? []), item]);
    });
    return [...groups].map(([key, items]) => line(key, items, whole));
  };
  const each = group((item, index) => `${item.kind}-${item.refId}-${index}`);
  const series =
    each.length <= listed
      ? each
      : group((item) => `${signed(item.amount)}-${item.kind}-${item.refId}`);
  const lines =
    series.length <= listed
      ? series
      : group((item) => `${signed(item.amount)}-${item.kind}`, true);
  return [
    ...lines.filter(({ amount }) => signed(amount) === "in"),
    ...lines.filter(({ amount }) => signed(amount) === "out"),
  ];
}

/** What enters and leaves each account until the date, and the accounts that stay as they are. */
export function projectionAccounts<
  T extends {
    accountId: string | null;
    name: string | null;
    balance: string | null;
    reserved: string;
  },
>(rows: readonly T[], movements: readonly ProjectionMovement[]) {
  const all = rows.map((row) => {
    const mine = movements.filter((item) => item.accountId === row.accountId);
    const of = (side: "in" | "out") =>
      mine
        .filter(({ amount }) => signed(amount) === side)
        .reduce((sum, { amount }) => sum.plus(amount), new Money(0))
        .toFixed(2);
    return { ...row, in: of("in"), out: of("out") };
  });
  const moves = (row: (typeof all)[number]) =>
    [row.in, row.out].some((value) => !new Money(value).isZero());
  // An account without a balance stays in sight: informing it is the next step.
  const still = all.filter(
    (row) =>
      row.balance !== null &&
      [row.in, row.out, row.reserved].every((value) =>
        new Money(value).isZero(),
      ),
  );
  return {
    // Where money moves first, and then the largest.
    changed: all
      .filter((row) => !still.includes(row))
      .sort(
        (a, b) =>
          Number(moves(b)) - Number(moves(a)) ||
          new Money(b.balance ?? 0).cmp(a.balance ?? 0),
      ),
    still: still.length
      ? {
          names: still.map((row) => row.name ?? ""),
          total: still
            .reduce((sum, row) => sum.plus(row.balance!), new Money(0))
            .toFixed(2),
        }
      : null,
  };
}

/** The projected money split into what is free and what goals keep. */
export function projectionSplit(row: {
  projected: string | null;
  reserved: string;
}) {
  if (row.projected === null) return null;
  return {
    subtotal: new Money(row.projected).plus(row.reserved).toFixed(2),
    shares: sharesOf({ free: row.projected, reserved: row.reserved }),
  };
}

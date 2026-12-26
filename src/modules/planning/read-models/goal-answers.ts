import { contractProblems } from "@/modules/flows/contracts/problems";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { Money } from "@/modules/transactions/domain/ledger";
import { goalDetailsSchema } from "../contracts/validation";
import { addMonthsClamped } from "../domain/calendar";
import type { BudgetEntry } from "../domain/budget";
import {
  essentialMonthly,
  goalProgress,
  type Goal,
  type GoalDetails,
} from "../domain/goal";

type Answers = Readonly<Record<string, string | boolean>>;

/** What a person answers about a goal, a yearly bill or a reserve, as typed. */
export const goalAnswers = (goal?: GoalDetails) => ({
  kind: (goal?.kind ?? "") as string,
  name: goal?.name ?? "",
  target: goal?.target ?? "",
  deadline: goal?.deadline ?? "",
  emergencyMonths: goal?.emergencyMonths ? String(goal.emergencyMonths) : "",
  /** Several categories are one text, separated by "|". */
  essentialCategoryIds: (goal?.essentialCategoryIds ?? []).join("|"),
  essentialMonthly: goal?.essentialMonthly ?? "",
  priority: String(goal?.priority ?? 2),
  accountId: goal?.accountId ?? "",
  categoryId: goal?.categoryId ?? "",
});
const text = (value: unknown) => String(value ?? "").trim();
export const isEmergency = (answers: Answers) => answers.kind === "emergency";
export const essentialsOf = (answers: Answers) =>
  text(answers.essentialCategoryIds).split("|").filter(Boolean);
export const goalDetailsOf = (
  answers: Answers,
  /** Takes the place of the name while the person gives none. */
  usualName = "",
): GoalDetails => {
  const emergency = isEmergency(answers);
  const months = text(answers.emergencyMonths);
  return {
    kind: answers.kind as GoalDetails["kind"],
    name: text(answers.name) || usualName,
    target: emergency ? null : normalizeAmount(text(answers.target)) || null,
    deadline: text(answers.deadline) || null,
    priority: Number(answers.priority) as GoalDetails["priority"],
    accountId: text(answers.accountId) || null,
    categoryId:
      answers.kind === "provision" ? text(answers.categoryId) || null : null,
    emergencyMonths:
      emergency && /^\d{1,2}$/.test(months) ? Number(months) : null,
    essentialCategoryIds: emergency ? essentialsOf(answers) : [],
    essentialMonthly: emergency
      ? normalizeAmount(text(answers.essentialMonthly)) || null
      : null,
  };
};
export function goalProblems(details: GoalDetails) {
  const refused = contractProblems(goalDetailsSchema, details);
  // Either of the two answers it, so the one on the screen says what is missing.
  return refused.includes("essentialCategoryIds")
    ? [...refused, "essentialMonthly"]
    : refused;
}

/** Usual deadlines, in months from today, each with its date. */
export const usualDeadlines = (today: string) =>
  [6, 12, 24].map((months) => ({
    months,
    date: addMonthsClamped(today, months),
  }));

/**
 * What the answers lead to, by the same calculation the saved goal uses: the target, how much to
 * set aside a month and what one month costs.
 */
export function goalReading(
  answers: Answers,
  entries: readonly BudgetEntry[],
  today: string,
) {
  const details = goalDetailsOf(answers);
  const readable = (value: string | null) =>
    value === null ? null : positiveAmount(value);
  const goal: Goal = {
    ...details,
    target: readable(details.target),
    essentialMonthly: readable(details.essentialMonthly),
    id: "",
    version: 0,
    status: "active",
    contributions: [],
  };
  return goalProgress(
    goal,
    today,
    essentialMonthly([...entries], new Set(goal.essentialCategoryIds), today),
  );
}
/** What each category costs in a usual month, the dearest first; null when nothing went out. */
export const categoryAverages = <C extends { id: string }>(
  categories: readonly C[],
  entries: readonly BudgetEntry[],
  today: string,
) =>
  categories
    .map((category) => ({
      ...category,
      average: essentialMonthly([...entries], new Set([category.id]), today),
    }))
    .sort((a, b) => new Money(b.average ?? 0).cmp(a.average ?? 0));

/** What the money is for comes first; the rest is one screen. */
export const goalSteps = [{ id: "kind" }] as const;

/**
 * Money set aside or taken back, as typed: what the goal comes to and whether the account has that
 * much without a goal. `free` is null while the balance is not known, and then nothing is refused.
 */
export function movementReading(
  typed: string,
  mode: "reserve" | "take",
  goal: { reserved: string; target: string | null },
  free: string | null,
) {
  const amount = positiveAmount(typed);
  const signed = amount
    ? new Money(amount).times(mode === "take" ? -1 : 1)
    : null;
  const after = new Money(goal.reserved).plus(signed ?? 0);
  return {
    /** What the route receives: minus takes it back. */
    signed: signed?.toFixed(2) ?? null,
    after: after.toFixed(2),
    percent:
      goal.target && new Money(goal.target).gt(0)
        ? Math.min(
            Math.max(after.div(goal.target).times(100).floor().toNumber(), 0),
            100,
          )
        : null,
    /** More than the account has without a goal. */
    short: mode === "reserve" && !!signed && free !== null && signed.gt(free),
    /** More than what the goal holds. */
    beyond: mode === "take" && after.isNegative(),
  };
}

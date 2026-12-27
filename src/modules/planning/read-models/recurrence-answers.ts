import { contractProblems } from "@/modules/flows/contracts/problems";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { recurrenceDetailsSchema } from "../contracts/validation";
import {
  addDays,
  bankHoliday,
  isBusinessDay,
  nextBusinessDay,
} from "../domain/calendar";
import {
  seriesDates,
  type RecurrenceDetails,
  type RecurrenceUnit,
  type Suggestion,
} from "../domain/recurrence";

/** Series are kept in reais, so only an account in reais can hold one. */
export const holdsSeries = ({ currency }: { currency: string }) =>
  currency === "BRL";

/** The accounts a new series can go to. */
export const seriesAccounts = <
  Account extends { currency: string; archived: boolean },
>(
  accounts: readonly Account[],
) => accounts.filter((account) => !account.archived && holdsSeries(account));

type Answers = Readonly<Record<string, string | boolean>>;

/** What a person answers about a bill or income that repeats, as typed. */
export const recurrenceAnswers = (
  start: { today: string; accountId: string },
  source: Partial<RecurrenceDetails> = {},
) => ({
  /** Only asked when the terms change from a date on. */
  from: start.today,
  kind: (source.kind ?? "expense") as string,
  name: source.name ?? "",
  amount: source.amount ?? "",
  amountType: (source.amountType ?? "fixed") as string,
  unit: (source.unit ?? "month") as string,
  interval: String(source.interval ?? 1),
  startDate: source.startDate ?? "",
  endDate: source.endDate ?? "",
  accountId: source.accountId ?? start.accountId,
  categoryId: source.categoryId ?? "",
});

/**
 * What the history already answers about a series that it suggests. Nothing when none of `accounts`
 * is the one of the suggestion: an amount in dollars must not be saved as reais.
 */
export const suggestedRecurrence = (
  suggestion: Suggestion,
  accounts: readonly { id: string }[],
): Partial<RecurrenceDetails> | undefined =>
  accounts.some(({ id }) => id === suggestion.accountId)
    ? {
        name: suggestion.name,
        kind: suggestion.kind,
        amount: suggestion.amount,
        amountType: "estimated",
        unit: "month",
        interval: 1,
        startDate: suggestion.lastDate,
        accountId: suggestion.accountId,
        endDate: null,
        categoryId: null,
      }
    : undefined;

const text = (value: unknown) => String(value ?? "").trim();
export const intervalOf = (answers: Answers) =>
  /^\d{1,3}$/.test(text(answers.interval)) ? Number(answers.interval) : 0;
export const recurrenceDetailsOf = (
  answers: Answers,
  active = true,
): RecurrenceDetails => ({
  name: text(answers.name),
  kind: answers.kind as RecurrenceDetails["kind"],
  amount: normalizeAmount(text(answers.amount)),
  amountType: answers.amountType as RecurrenceDetails["amountType"],
  unit: answers.unit as RecurrenceUnit,
  interval: intervalOf(answers),
  startDate: text(answers.startDate),
  endDate: text(answers.endDate) || null,
  accountId: text(answers.accountId),
  categoryId:
    answers.kind === "expense" ? text(answers.categoryId) || null : null,
  active,
});
export const recurrenceProblems = (answers: Answers) =>
  contractProblems(recurrenceDetailsSchema, recurrenceDetailsOf(answers));

/** The usual rhythms, as "interval-unit"; any other one is typed. */
export const usualCadences = ["1-month", "1-week", "2-week", "1-year"];

/** What is still to be answered, in the order of the sentence. */
export const recurrenceParts = [
  "kind",
  "name",
  "cadence",
  "startDate",
  "amount",
  "accountId",
] as const;
export type RecurrencePart = (typeof recurrenceParts)[number];
const partOf: Partial<Record<string, RecurrencePart>> = {
  unit: "cadence",
  interval: "cadence",
  name: "name",
  startDate: "startDate",
  amount: "amount",
  accountId: "accountId",
};
export const openParts = (answers: Answers) => {
  const missing = new Set(
    recurrenceProblems(answers).map((field) => partOf[field]),
  );
  return recurrenceParts.filter((part) => missing.has(part));
};

/** The first date from a day on, where it really falls and why it moved. */
export function firstOccurrence(details: RecurrenceDetails, since: string) {
  const from = since > details.startDate ? since : details.startDate;
  const date = seriesDates(details, from, addDays(from, 366 * 11))[0];
  if (!date) return null;
  return {
    date,
    effective: isBusinessDay(date) ? date : nextBusinessDay(date),
    movedBy: isBusinessDay(date) ? null : (bankHoliday(date) ?? "weekend"),
  } as const;
}

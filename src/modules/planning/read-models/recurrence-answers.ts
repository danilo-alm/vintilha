import { contractProblems } from "@/modules/flows/contracts/problems";
import { addMonths } from "@/modules/cards/domain/card";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { recurrenceDetailsSchema } from "../contracts/validation";
import { daysInMonthOf, weekday } from "../domain/calendar";
import {
  seriesDates,
  type RecurrenceDetails,
  type RecurrenceUnit,
} from "../domain/recurrence";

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

/** Three months from the first date, with the days the series falls on, and the next dates. */
export function recurrenceMonths(
  details: RecurrenceDetails,
  /** First day shown, when the series began long ago. */
  since = details.startDate,
) {
  const first = (since > details.startDate ? since : details.startDate).slice(
    0,
    7,
  );
  const last = addMonths(first, 2);
  const dates = seriesDates(details, `${first}-01`, `${last}-31`);
  return {
    /** The next three, however far apart they are. */
    next: seriesDates(details, since, `${addMonths(first, 120)}-31`).slice(
      0,
      3,
    ),
    months: [0, 1, 2].map((step) => {
      const month = addMonths(first, step);
      const [year, number] = month.split("-").map(Number) as [number, number];
      return {
        month,
        /** Empty cells before day 1, with the week starting on Sunday. */
        offset: weekday(`${month}-01`),
        days: Array.from({ length: daysInMonthOf(year, number) }, (_, day) =>
          dates.includes(`${month}-${String(day + 1).padStart(2, "0")}`),
        ),
      };
    }),
  };
}

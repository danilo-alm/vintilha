import { contractProblems } from "@/modules/flows/contracts/problems";
import {
  exceeds,
  isPositive,
} from "@/modules/transactions/read-models/amounts";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { createSchema, obligationSchema } from "../contracts/validation";
import { computeShares, me, type SharedExpense } from "../domain/sharing";
import { splitRemaining } from "./sharing";

/** What a person answers about a split or an amount between two people, as typed. */
type Answers = Readonly<Record<string, string | boolean>>;
export interface SplitRow {
  key: string;
  person: string;
  /** Weight or amount, depending on the method. */
  value: string;
}
/** The owner is always in the split: nobody else's access is involved, only names in this space. */
export const ownerKey = "me";
export const startValue = (method: string) => (method === "amount" ? "" : "1");
export const startRows = (): SplitRow[] => [
  { key: ownerKey, person: "", value: "1" },
  { key: "p0", person: "", value: "1" },
];
export const sharingAnswers = (today: string) => ({
  kind: "",
  date: today,
  // An expense that was split.
  total: "",
  entryId: "",
  splitDescription: "",
  method: "equal",
  people: JSON.stringify(startRows()),
  payer: "",
  // An amount between two people.
  direction: "",
  person: "",
  amount: "",
  description: "",
});
export const isSplit = (answers: Answers) => answers.kind === "split";
export const rowsOf = (answers: Answers) =>
  JSON.parse(String(answers.people)) as SplitRow[];

const text = (value: unknown) => String(value ?? "").trim();
const money = (value: unknown) =>
  normalizeAmount(String(value ?? "")).replace(/\s/g, "");
const moneyPattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const weightPattern = /^\d{1,12}(\.\d{1,4})?$/;

/** Rows whose name is missing, reserved or already used in another row. */
export function wrongNames(rows: readonly SplitRow[]) {
  const plain = (row: SplitRow) => row.person.trim().toLocaleLowerCase();
  const others = rows.filter((row) => row.key !== ownerKey);
  return others.flatMap((row) => {
    const repeated =
      !!plain(row) &&
      others.filter((other) => plain(other) === plain(row)).length > 1;
    return !plain(row) || plain(row) === me || repeated
      ? [{ key: row.key, repeated }]
      : [];
  });
}

/** The parts as they will be saved, from the same exact function the server applies. */
export function splitReading(answers: Answers) {
  const rows = rowsOf(answers);
  const method = answers.method as SharedExpense["method"];
  const total = money(answers.total);
  const participants = rows.map((row) => ({
    person: row.key === ownerKey ? me : row.person.trim() || row.key,
    value: method === "equal" ? null : money(row.value) || "0",
  }));
  const readable =
    moneyPattern.test(total) &&
    isPositive(total) &&
    participants.every(
      ({ value }) =>
        value === null ||
        (method === "amount" ? moneyPattern : weightPattern).test(value),
    );
  const shares = readable ? computeShares(total, method, participants) : null;
  return {
    rows: rows.map((row, index) => ({
      ...row,
      share: shares?.[participants[index]!.person] ?? null,
    })),
    participants,
    shares,
    /** What is left to close the total by amount; null in the other methods. */
    remaining:
      readable && method === "amount"
        ? splitRemaining(
            total,
            participants.map(({ value }) => value!),
          )
        : null,
  };
}

export function sharingDetailsOf(answers: Answers, requestId: string) {
  if (isSplit(answers)) {
    const payer = rowsOf(answers).find((row) => row.key === answers.payer);
    return {
      requestId,
      entryId: text(answers.entryId) || null,
      description: text(answers.splitDescription),
      date: text(answers.date),
      total: money(answers.total),
      method: answers.method,
      paidBy: !payer || payer.key === ownerKey ? me : payer.person.trim(),
      participants: splitReading(answers).participants,
    };
  }
  const person = text(answers.person);
  const receives = answers.direction === "receive";
  return {
    requestId,
    debtor: receives ? person : me,
    creditor: receives ? me : person,
    description: text(answers.description),
    amount: money(answers.amount),
    date: text(answers.date),
  };
}
export function sharingProblems(answers: Answers) {
  // Any id does: the real one goes with the request.
  const details = sharingDetailsOf(
    answers,
    "00000000-0000-4000-8000-000000000000",
  );
  if (!isSplit(answers))
    return contractProblems(obligationSchema, details, {
      debtor: "person",
      creditor: "person",
      "": "person",
    });
  const refused = contractProblems(createSchema, details, {
    description: "splitDescription",
    participants: "people",
    paidBy: "people",
  });
  return wrongNames(rowsOf(answers)).length || !splitReading(answers).shares
    ? [...refused, "people"]
    : refused;
}

/**
 * The amount of one reimbursement as it goes to the server, or null when it is not a positive
 * amount up to what is open. The server decides again.
 */
export function settlementAmount(typed: string, open: string) {
  const value = money(typed);
  return moneyPattern.test(value) && isPositive(value) && !exceeds(value, open)
    ? value
    : null;
}

import { contractProblems } from "@/modules/flows/contracts/problems";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { startSchema } from "../contracts/validation";

type Answers = Readonly<Record<string, string | boolean>>;

/** What a person answers to compare an account with its statement, and what the server receives. */
export const startDetailsOf = (answers: Answers, requestId: string) => ({
  requestId,
  accountId: String(answers.accountId),
  from: String(answers.from),
  to: String(answers.to),
  statementBalance: normalizeAmount(
    String(answers.statementBalance ?? ""),
  ).replace(/\s/g, ""),
  note: String(answers.note ?? "").trim(),
});
export const startProblems = (answers: Answers) =>
  contractProblems(
    startSchema,
    // Any id does: the real one goes with the request.
    startDetailsOf(answers, "00000000-0000-4000-8000-000000000000"),
  );

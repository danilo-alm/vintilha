import { contractProblems } from "@/modules/flows/contracts/problems";
import { rateSchema } from "@/modules/transactions/contracts/validation";
import { isZeroAmount } from "@/modules/transactions/read-models/amounts";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";

type Answers = Readonly<Record<string, string | boolean>>;

/** What a person answers about an exchange rate, and what the server receives. */
export const rateDetailsOf = (
  answers: Answers,
  /** Said as the source when the person names none. */
  manual: string,
) => ({
  currency: answers.currency,
  date: String(answers.date),
  rate: normalizeAmount(String(answers.rate ?? "")),
  source: String(answers.source ?? "").trim() || manual,
});
export function rateProblems(details: ReturnType<typeof rateDetailsOf>) {
  const refused = contractProblems(rateSchema, details);
  return !refused.includes("rate") && isZeroAmount(details.rate)
    ? [...refused, "rate"]
    : refused;
}

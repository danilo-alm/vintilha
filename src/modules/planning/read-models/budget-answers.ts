import { contractProblems } from "@/modules/flows/contracts/problems";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { budgetDetailsSchema } from "../contracts/validation";
import type { Budget } from "../domain/budget";

type Answers = Readonly<Record<string, string | boolean>>;

/** What a person answers about a limit, as typed. "" as category is the overall budget. */
export const budgetAnswers = (month: string, budget?: Partial<Budget>) => ({
  categoryId: budget?.categoryId ?? "",
  limit: budget?.limit ?? "",
  name: budget?.name ?? "",
  startMonth: budget?.startMonth ?? month,
  carryOver: (budget?.carryOver ?? "reset") as string,
  cardBase: (budget?.cardBase ?? "commitments") as string,
  alertPercent: String(budget?.alertPercent ?? 80),
});
export const budgetDetailsOf = (
  answers: Answers,
  /** Named after what it limits until the person gives it another name. */
  usualName: string,
) => ({
  name:
    String(answers.name ?? "").trim() || usualName.trim().slice(0, 80).trim(),
  categoryId: String(answers.categoryId) || null,
  limit: normalizeAmount(String(answers.limit ?? "")),
  startMonth: String(answers.startMonth),
  carryOver: answers.carryOver,
  cardBase: answers.cardBase as Budget["cardBase"],
  alertPercent: /^\d+$/.test(String(answers.alertPercent).trim())
    ? Number(answers.alertPercent)
    : 0,
});
export const budgetProblems = (details: ReturnType<typeof budgetDetailsOf>) =>
  contractProblems(budgetDetailsSchema, details);

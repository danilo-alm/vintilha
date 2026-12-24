import { contractProblems } from "@/modules/flows/contracts/problems";
import { ruleSchema } from "../contracts/validation";
import type { Rule, RuleDetails } from "../domain/ledger";

type Answers = Readonly<Record<string, string | boolean>>;
/** A rule has to do at least one of these. */
export const ruleEffects = ["setCategoryId", "renameTo", "addTagIds"] as const;

/** What a person answers about a rule, as typed. Several tags are one text, separated by "|". */
export const ruleAnswers = (rule?: Rule) => ({
  matchValue: rule?.matchValue ?? "",
  setCategoryId: rule?.setCategoryId ?? "",
  renameTo: rule?.renameTo ?? "",
  addTagIds: rule?.addTagIds.join("|") ?? "",
  matchField: (rule?.matchField ?? "any") as string,
  matchType: (rule?.matchType ?? "contains") as string,
  accountId: rule?.accountId ?? "",
  name: rule?.name ?? "",
  priority: String(rule?.priority ?? 100),
  active: rule?.active ?? true,
});
const text = (value: unknown) => String(value ?? "").trim();
export const ruleDetailsOf = (answers: Answers): RuleDetails => {
  const priority = text(answers.priority);
  return {
    // Named after what it looks for until the person gives it another name.
    name: text(answers.name) || text(answers.matchValue).slice(0, 80).trim(),
    matchField: answers.matchField as RuleDetails["matchField"],
    matchType: answers.matchType as RuleDetails["matchType"],
    matchValue: text(answers.matchValue),
    accountId: text(answers.accountId) || null,
    setCategoryId: text(answers.setCategoryId) || null,
    addTagIds: text(answers.addTagIds).split("|").filter(Boolean),
    renameTo: text(answers.renameTo) || null,
    active: answers.active === true,
    priority: /^\d+$/.test(priority) ? Number(priority) : -1,
  };
};
/**
 * That a rule does something belongs to no single answer (""). In a rule that exists, the change
 * that takes its last effect away is refused beside the line that was open.
 */
export function ruleProblems(answers: Answers, rule?: Rule) {
  const refused = contractProblems(ruleSchema, ruleDetailsOf(answers));
  return rule && refused.includes("") ? [...refused, ...ruleEffects] : refused;
}

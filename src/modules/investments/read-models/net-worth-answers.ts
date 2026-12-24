import { contractProblems } from "@/modules/flows/contracts/problems";
import { netWorthDetailsSchema } from "../contracts/validation";
import { netWorthKinds, type NetWorthItemDetails } from "../domain/portfolio";

/** What the person answers about an asset or a debt; "" is what was left out. */
export type NetWorthAnswers = {
  side: string;
  kind: string;
  /** Empty while the name of the kind stands. */
  name: string;
  value: string;
  valueDate: string;
  principal: string;
  /** "yes" or "no". */
  hasTerms: string;
  installmentAmount: string;
  installmentsRemaining: string;
  nextDue: string;
  annualRate: string;
  debtNature: string;
  note: string;
};

type Answered = Record<string, string | boolean>;
export const isDebt = (answers: Answered) => answers.side === "liability";
export const hasTerms = (answers: Answered) =>
  isDebt(answers) && answers.hasTerms === "yes";

export const newNetWorthAnswers = (today: string): NetWorthAnswers => ({
  side: "",
  kind: "",
  name: "",
  value: "",
  valueDate: today,
  principal: "",
  hasTerms: "",
  installmentAmount: "",
  installmentsRemaining: "",
  nextDue: "",
  annualRate: "",
  debtNature: "informed",
  note: "",
});

export type NetWorthKind = (typeof netWorthKinds)[
  "asset" | "liability"][number];
export const kindsOf = (answers: Answered): readonly NetWorthKind[] =>
  netWorthKinds[isDebt(answers) ? "liability" : "asset"];

const decimal = (value: unknown) => String(value).trim().replace(",", ".");

/** What the server receives. `suggestedName` stands while the person did not write another one. */
export function netWorthDetailsOf(
  answers: NetWorthAnswers,
  suggestedName: string,
): NetWorthItemDetails {
  return {
    side: answers.side as NetWorthItemDetails["side"],
    kind: answers.kind,
    name: (answers.name.trim() || suggestedName).trim(),
    value: decimal(answers.value),
    valueDate: answers.valueDate,
    principal:
      isDebt(answers) && answers.principal.trim()
        ? decimal(answers.principal)
        : null,
    note: answers.note.trim(),
    debt: hasTerms(answers)
      ? {
          installmentAmount: decimal(answers.installmentAmount),
          installmentsRemaining: Number(answers.installmentsRemaining || NaN),
          nextDue: answers.nextDue,
          annualRate: decimal(answers.annualRate) || null,
          nature: answers.debtNature as "informed" | "estimated",
        }
      : null,
  };
}

export function answersOfItem(item: NetWorthItemDetails): NetWorthAnswers {
  return {
    side: item.side,
    kind: item.kind,
    name: item.name,
    value: item.value,
    valueDate: item.valueDate,
    principal: item.principal ?? "",
    hasTerms: item.debt ? "yes" : "no",
    installmentAmount: item.debt?.installmentAmount ?? "",
    installmentsRemaining: item.debt
      ? String(item.debt.installmentsRemaining)
      : "",
    nextDue: item.debt?.nextDue ?? "",
    annualRate: item.debt?.annualRate ?? "",
    debtNature: item.debt?.nature ?? "informed",
    note: item.note,
  };
}

/** Which answers the contract refuses. */
export const netWorthProblems = (details: NetWorthItemDetails) =>
  contractProblems(netWorthDetailsSchema, details, {
    "debt.installmentAmount": "installmentAmount",
    "debt.installmentsRemaining": "installmentsRemaining",
    "debt.nextDue": "nextDue",
    "debt.annualRate": "annualRate",
    "debt.nature": "debtNature",
  });

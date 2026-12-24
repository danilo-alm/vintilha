import { contractProblems } from "@/modules/flows/contracts/problems";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { obligationSchema } from "../contracts/validation";
import { addMonths } from "../domain/card";
import { obligationPreview } from "./cards";

/** What a person answers about the financing of one invoice, as typed. */
type Answers = Readonly<Record<string, string | boolean>>;
export interface FinancedInvoice {
  cycle: string;
  outstanding: string;
}
export const obligationAnswers = ({ cycle, outstanding }: FinancedInvoice) => ({
  type: "",
  financed: outstanding,
  count: "",
  installment: "",
  first: addMonths(cycle, 1),
  note: "",
});
export const isRevolving = (answers: Answers) => answers.type === "revolving";
const countOf = (answers: Answers) =>
  isRevolving(answers) ? 1 : Number(answers.count);
const money = (value: unknown) => normalizeAmount(String(value ?? ""));

export const obligationDetailsOf = (
  answers: Answers,
  { cycle }: FinancedInvoice,
  requestId: string,
) => ({
  requestId,
  type: answers.type,
  cycle,
  financedAmount: money(answers.financed),
  installments: countOf(answers),
  installmentAmount: money(answers.installment),
  firstCycle: String(answers.first),
  note: String(answers.note ?? "").trim(),
});
/** Total, charges and whether it finances more than the invoice owes, for the answers so far. */
export function obligationReading(answers: Answers, invoice: FinancedInvoice) {
  const count = countOf(answers);
  return obligationPreview({
    financed: positiveAmount(String(answers.financed ?? "")),
    installment: positiveAmount(String(answers.installment ?? "")),
    count: Number.isInteger(count) && count >= 1 && count <= 48 ? count : null,
    outstanding: invoice.outstanding,
  });
}
export function obligationProblems(answers: Answers, invoice: FinancedInvoice) {
  const refused = contractProblems(
    obligationSchema,
    // Any id does: the real one goes with the request.
    obligationDetailsOf(
      answers,
      invoice,
      "00000000-0000-4000-8000-000000000000",
    ),
    {
      financedAmount: "financed",
      installments: "count",
      installmentAmount: "installment",
      firstCycle: "first",
    },
  );
  return obligationReading(answers, invoice).aboveOutstanding
    ? [...refused, "financed"]
    : refused;
}

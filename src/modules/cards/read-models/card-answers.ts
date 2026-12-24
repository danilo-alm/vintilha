import { contractProblems } from "@/modules/flows/contracts/problems";
import type { Step } from "@/modules/flows/domain/step-flow";
import { cardDetailsSchema } from "../contracts/validation";
import {
  closingDate,
  currentCycle,
  dueDate,
  type CardDetails,
} from "../domain/card";

/** What the person answers about a card; "" is what was left out. */
export type CardAnswers = {
  /** An institution or `otherBank`; "" before the first answer. */
  bank: string;
  dueDay: string;
  closingDay: string;
  creditLimit: string;
  /** Empty while the suggested name stands. */
  nickname: string;
  last4: string;
  brand: string;
  payAccountId: string;
  product: string;
};
export const otherBank = "other";

/** From the logo everyone knows to the number that asks for thinking, in the order of the bill. */
export const cardSteps: readonly Step<CardAnswers>[] = [
  { id: "bank" },
  { id: "dueDay" },
  { id: "closingDay" },
  { id: "creditLimit" },
];

export const newCardAnswers: CardAnswers = {
  bank: "",
  dueDay: "",
  closingDay: "",
  creditLimit: "",
  nickname: "",
  last4: "",
  brand: "",
  payAccountId: "",
  product: "",
};

/** What the server receives. `suggestedName` stands while the person did not write another one. */
export function cardDetailsOf(
  answers: CardAnswers,
  suggestedName: string,
): CardDetails {
  return {
    nickname: (answers.nickname || suggestedName).trim(),
    institutionId: ["", otherBank].includes(answers.bank) ? null : answers.bank,
    last4: answers.last4.trim() || null,
    product: answers.product.trim(),
    closingDay: Number(answers.closingDay),
    dueDay: Number(answers.dueDay),
    creditLimit: answers.creditLimit.trim().replace(",", ".") || null,
    payAccountId: answers.payAccountId || null,
    currency: "BRL",
    brand: (answers.brand || null) as CardDetails["brand"],
  };
}

export function answersOfCard(card: CardDetails): CardAnswers {
  return {
    bank: card.institutionId ?? otherBank,
    dueDay: String(card.dueDay),
    closingDay: String(card.closingDay),
    creditLimit: card.creditLimit ?? "",
    nickname: card.nickname,
    last4: card.last4 ?? "",
    brand: card.brand ?? "",
    payAccountId: card.payAccountId ?? "",
    product: card.product,
  };
}

/** Which answers the contract refuses. */
export const cardProblems = (details: CardDetails) =>
  contractProblems(cardDetailsSchema, details, { institutionId: "bank" });

/** The days in real dates: a purchase made today closes and is due when. */
export function purchaseToday(
  terms: Pick<CardDetails, "closingDay" | "dueDay">,
  today: string,
) {
  const cycle = currentCycle(terms, today);
  return {
    today,
    closing: closingDate(terms, cycle),
    due: dueDate(terms, cycle),
  };
}

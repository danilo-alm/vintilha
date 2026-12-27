import { contractProblems } from "@/modules/flows/contracts/problems";
import type { Step } from "@/modules/flows/domain/step-flow";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { cardCreateSchema, cardDetailsSchema } from "../contracts/validation";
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
  /** What the current statement already has; asked only of a new card. */
  openInvoice: string;
};
export const otherBank = "other";

/** Only the bank is a question of its own; the rest is one screen, in the order of the bill. */
export const cardSteps: readonly Step<CardAnswers>[] = [{ id: "bank" }];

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
  openInvoice: "",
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
    openInvoice: "",
  };
}

/** A new card, with the current statement when the person said what it already has. */
export const newCardOf = (
  answers: CardAnswers,
  suggestedName: string,
  invoiceName: string,
) => {
  const amount = normalizeAmount(answers.openInvoice);
  return {
    ...cardDetailsOf(answers, suggestedName),
    openInvoice: /[1-9]/.test(amount)
      ? { amount, description: invoiceName }
      : null,
  };
};
export const newCardProblems = (card: ReturnType<typeof newCardOf>) =>
  contractProblems(cardCreateSchema, card, { institutionId: "bank" });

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

const validDay = (value: string) =>
  /^\d{1,2}$/u.test(value) && Number(value) >= 1 && Number(value) <= 31;

/** The same from the days as typed; null until both are days. */
export const statementOfToday = (
  { closingDay, dueDay }: Pick<CardAnswers, "closingDay" | "dueDay">,
  today: string,
) =>
  validDay(closingDay) && validDay(dueDay)
    ? purchaseToday(
        { closingDay: Number(closingDay), dueDay: Number(dueDay) },
        today,
      )
    : null;

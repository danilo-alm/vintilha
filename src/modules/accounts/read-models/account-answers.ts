import { contractProblems } from "@/modules/flows/contracts/problems";
import type { Step } from "@/modules/flows/domain/step-flow";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { accountDetailsSchema } from "../contracts/validation";
import type { AccountDetails } from "../domain/account";

/** What the person answers about an account; "" is what was left out. */
export type AccountAnswers = {
  /** An institution, `cashPlace` or `otherPlace`; "" before the first answer. */
  place: string;
  /** Empty while the suggested name stands. */
  nickname: string;
  type: string;
  currency: string;
  maskedIdentifier: string;
  favorite: boolean;
  /** Only on creation: the balance today, recorded as the opening balance (D-28). */
  openingBalance: string;
};
/** Money in hand: an account of its own, without a bank. */
export const cashPlace = "cash";
export const otherPlace = "other";

export const accountSteps: readonly Step<AccountAnswers>[] = [{ id: "place" }];

export const newAccountAnswers: AccountAnswers = {
  place: "",
  nickname: "",
  type: "checking",
  currency: presentationCurrency,
  maskedIdentifier: "",
  favorite: false,
  openingBalance: "",
};

const institutionOf = (place: string) =>
  [cashPlace, otherPlace, ""].includes(place) ? null : place;

/** Where the money is decides the type only when it is cash; a type chosen before stays. */
export function choosePlace(
  answers: AccountAnswers,
  place: string,
): Partial<AccountAnswers> {
  if (place === cashPlace) return { place, type: "cash" };
  return { place, ...(answers.type === "cash" && { type: "checking" }) };
}

/** What the server receives. `suggestedName` stands while the person did not write another one. */
export function accountDetailsOf(
  answers: AccountAnswers,
  suggestedName: string,
): AccountDetails {
  return {
    nickname: (answers.nickname || suggestedName).trim(),
    institutionId: institutionOf(answers.place),
    type: answers.type as AccountDetails["type"],
    currency: answers.currency as AccountDetails["currency"],
    favorite: answers.favorite,
    maskedIdentifier: answers.maskedIdentifier.trim() || null,
  };
}

export function answersOfAccount(account: AccountDetails): AccountAnswers {
  return {
    place: account.institutionId ?? otherPlace,
    nickname: account.nickname,
    type: account.type,
    currency: account.currency,
    maskedIdentifier: account.maskedIdentifier ?? "",
    favorite: account.favorite,
    openingBalance: "",
  };
}

/** Which answers the contract refuses. */
export const accountProblems = (details: AccountDetails) =>
  contractProblems(accountDetailsSchema, details, { institutionId: "place" });

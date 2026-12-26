import { contractProblems } from "@/modules/flows/contracts/problems";
import type { Step } from "@/modules/flows/domain/step-flow";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { accountDetailsSchema } from "../contracts/validation";
import {
  accountTypes,
  type AccountDetails,
  type AccountType,
} from "../domain/account";

/** What the person answers about an account; "" is what was left out. */
export type AccountAnswers = {
  /** An institution or `otherPlace`; "" before the first answer. */
  place: string;
  /** Empty while the suggested name stands. */
  nickname: string;
  type: string;
  currency: string;
  maskedIdentifier: string;
  favorite: boolean;
  /** Only on creation: the balance today, recorded as the opening balance (D-28). */
  openingBalance: string;
  /** The day whose start that balance refers to; "" is today. */
  balanceDate: string;
};
/** Money in hand, or a bank that is not in the catalog. */
export const otherPlace = "other";

export const accountSteps: readonly Step<AccountAnswers>[] = [
  { id: "place" },
  { id: "type" },
];

export const newAccountAnswers: AccountAnswers = {
  place: "",
  nickname: "",
  type: "checking",
  currency: presentationCurrency,
  maskedIdentifier: "",
  favorite: false,
  openingBalance: "",
  balanceDate: "",
};

const institutionOf = (place: string) =>
  [otherPlace, ""].includes(place) ? null : place;

/** A bank does not keep money in hand; any other type chosen before stays. */
export const choosePlace = (
  answers: AccountAnswers,
  place: string,
): Partial<AccountAnswers> => ({
  place,
  ...(institutionOf(place) && answers.type === "cash" && { type: "checking" }),
});

/** Money in hand is one of the types of what has no bank, and the likely one. */
export const typesFor = (place: string): readonly AccountType[] =>
  institutionOf(place)
    ? accountTypes.filter((type) => type !== "cash")
    : ["cash", ...accountTypes.filter((type) => type !== "cash")];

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
    balanceDate: "",
  };
}

/** Which answers the contract refuses. */
export const accountProblems = (details: AccountDetails) =>
  contractProblems(accountDetailsSchema, details, { institutionId: "place" });

import { useTranslations } from "next-intl";
import type { CardAnswers } from "../read-models/card-answers";

/** What to say about an answer the contract of a card refuses. */
export function useCardMessage() {
  const t = useTranslations("Cards");
  return (field: string, { creditLimit }: Pick<CardAnswers, "creditLimit">) =>
    ({
      nickname: t("nicknameError"),
      last4: t("last4Error"),
      dueDay: t("dayError"),
      closingDay: t("dayError"),
      creditLimit: t(
        /[1-9]/u.test(creditLimit) ? "limitError" : "limitPositive",
      ),
    })[field] ?? t("nicknameError");
}

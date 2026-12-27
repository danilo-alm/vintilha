import { useTranslations } from "next-intl";
import { useNicknames } from "@/lib/entity-selectors";
import { freeName } from "@/modules/common/domain/free-name";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";

/** "Cartão Itaú", or with a number when that is taken; "" without a bank. */
export function useSuggestedCardName() {
  const t = useTranslations("Cards");
  const taken = useNicknames("cards.cards");
  return (id: string) => {
    const bank = findInstitution(id);
    return bank
      ? freeName([t("suggestedName", { bank: everydayName(bank) })], taken)
      : "";
  };
}

import { useTranslations } from "next-intl";
import { useNicknames } from "@/lib/entity-selectors";
import { freeName } from "@/modules/common/domain/free-name";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import type { AccountType } from "../domain/account";

/** "Conta Itaú", told apart by its type when that is taken; money in hand has a name of its own. */
export function useSuggestedAccountName() {
  const t = useTranslations("PersistentAccounts");
  const taken = useNicknames("accounts.accounts");
  return (place: string, type: string) => {
    const bank = findInstitution(place);
    const name = bank && t("suggestedName", { bank: everydayName(bank) });
    return name
      ? freeName(
          // A second account in the bank is told apart by what it is.
          type ? [name, `${name}, ${t(type as AccountType)}`] : [name],
          taken,
        )
      : type === "cash"
        ? t("cashPlace")
        : "";
  };
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { findInstitution } from "@/modules/institutions/catalog";
import type { AccountView } from "../domain/account";

/** Where an account is, in few words: "Itaú, corrente, final 4321". */
export function useAccountPlace() {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  return (
    account: Pick<AccountView, "institutionId" | "type" | "maskedIdentifier">,
    /** On its own page there is room for the whole type: "Itaú, conta corrente". */
    { whole = false } = {},
  ) => {
    const institution = findInstitution(account.institutionId);
    return {
      institution,
      place: [
        institution?.name,
        !institution
          ? t(account.type)
          : whole
            ? t(account.type).toLocaleLowerCase(locale)
            : extras(`type_${account.type}`),
        account.maskedIdentifier
          ? extras("identifierShort", { value: account.maskedIdentifier })
          : null,
      ]
        .filter(Boolean)
        .join(", "),
    };
  };
}

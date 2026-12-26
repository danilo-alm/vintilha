import { useTranslations } from "next-intl";
import { everydayName } from "@/components/financial/institution-choices";
import { findInstitution } from "@/modules/institutions/catalog";

/** "Fatura do Itaú": how a bill is told apart by whoever pays more than one card. */
export function useInvoiceTitle() {
  const t = useTranslations("Cards");
  return (institutionId: string | null) => {
    const bank = findInstitution(institutionId);
    return bank
      ? t("invoiceOf", {
          gender: bank.feminine ? "f" : "m",
          name: everydayName(bank),
        })
      : t("invoiceOfCard");
  };
}

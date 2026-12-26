import { useTranslations } from "next-intl";
import { everydayName } from "@/components/financial/institution-choices";
import { findInstitution } from "@/modules/institutions/catalog";

/** "Fatura do Itaú", or "Fatura de novembro do Itaú": how a bill is told apart from the others. */
export function useInvoiceTitle() {
  const t = useTranslations("Cards");
  return (institutionId: string | null, month?: string) => {
    const bank = findInstitution(institutionId);
    if (!bank) return month ? t("invoiceMonth", { month }) : t("invoiceOfCard");
    const of = {
      gender: bank.feminine ? "f" : "m",
      name: everydayName(bank),
    };
    return month ? t("invoiceMonthOf", { month, ...of }) : t("invoiceOf", of);
  };
}

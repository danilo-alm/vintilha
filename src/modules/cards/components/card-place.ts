import { useTranslations } from "next-intl";
import { findInstitution } from "@/modules/institutions/catalog";
import type { Card } from "../domain/card";

/** The bank and the end of the number: how a card is told apart in one short line. */
export function useCardPlace() {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  return (
    card: Pick<Card, "institutionId" | "last4" | "product" | "brand">,
    { whole = false }: { whole?: boolean } = {},
  ) => {
    const institution = findInstitution(card.institutionId);
    const place = [
      institution?.name,
      (whole || !card.last4) && card.product,
      whole && card.brand && extras(`brand_${card.brand}`),
      card.last4 && `•••• ${card.last4}`,
    ]
      .filter(Boolean)
      .join(", ");
    return { institution, place: place || t("noInstitution") };
  };
}

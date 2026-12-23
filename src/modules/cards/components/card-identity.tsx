"use client";

import { useTranslations } from "next-intl";
import { InstitutionIdentity } from "@/components/financial/institution-identity";
import { findInstitution } from "@/modules/institutions/catalog";
import type { Card } from "../domain/card";
import { CardsIcon } from "@/components/icons";

export function CardIdentity({
  card,
}: {
  card: Pick<Card, "institutionId" | "last4" | "product">;
}) {
  const t = useTranslations("Cards");
  const institution = findInstitution(card.institutionId);
  const detail = [
    card.last4 ? `•••• ${card.last4}` : null,
    card.product || null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <InstitutionIdentity
      // Without an institution, what identifies the card is its number.
      name={institution?.name ?? (detail || t("noInstitution"))}
      detail={institution ? detail : undefined}
      accent={institution?.accent}
      secondaryAccent={institution?.secondaryAccent}
      logo={institution?.logo}
      icon={CardsIcon}
    />
  );
}

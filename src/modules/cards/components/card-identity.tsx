"use client";

import { useTranslations } from "next-intl";
import { InstitutionIdentity } from "@/components/financial/institution-identity";
import { findInstitution } from "@/modules/institutions/catalog";
import type { Card } from "../domain/card";

export function CardIdentity({
  card,
}: {
  card: Pick<Card, "institutionId" | "last4" | "product">;
}) {
  const t = useTranslations("Cards");
  const institution = findInstitution(card.institutionId);
  return (
    <InstitutionIdentity
      name={institution?.name ?? t("noInstitution")}
      detail={[card.last4 ? `•••• ${card.last4}` : null, card.product || null]
        .filter(Boolean)
        .join(" · ")}
      accent={institution?.accent}
      secondaryAccent={institution?.secondaryAccent}
      logo={institution?.logo}
    />
  );
}

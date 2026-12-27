"use client";

import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { findInstitution } from "@/modules/institutions/catalog";
import { stateTones } from "../connection-texts";
import type { ConnectionState } from "../read-models/connections";

export function BankMark({
  catalogId,
  size,
}: {
  catalogId: string | null;
  size?: "xs" | "sm" | "md";
}) {
  const known = findInstitution(catalogId ?? "");
  return (
    <InstitutionMark
      size={size}
      accent={known?.accent}
      secondaryAccent={known?.secondaryAccent}
      logo={known?.logo}
    />
  );
}

/** A bank in order needs no label. */
export function StateBadge({ state }: { state: ConnectionState }) {
  const t = useTranslations("Connections");
  return state === "current" ? null : (
    <Badge tone={stateTones[state]}>{t(`state_${state}`)}</Badge>
  );
}

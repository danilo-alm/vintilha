"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pluggyAddress } from "../read-models/connect-flow";

/** The way to Pluggy, in another tab: the person comes back with something copied. */
export function PluggyLink({ className }: { className?: string }) {
  const t = useTranslations("Connections");
  return (
    <Button asChild variant="outline" className={className}>
      <a href={pluggyAddress} target="_blank" rel="noreferrer">
        {t("openPluggy")}
        <ArrowUpRight aria-hidden="true" />
      </a>
    </Button>
  );
}

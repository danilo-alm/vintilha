"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { AreaItem } from "@/components/ui/area-nav";
import { payeesHref } from "../presentation/payee-href";

/** The pages of the movements: every record, or everyone they were with. */
export function useLedgerTabs(): AreaItem[] {
  const pathname = usePathname();
  const t = useTranslations("LedgerFlow");
  const payees = useTranslations("Payees");
  return [
    {
      href: "/app/transactions",
      label: t("title"),
      current: pathname !== payeesHref,
    },
    {
      href: payeesHref,
      label: payees("title"),
      current: pathname === payeesHref,
    },
  ];
}

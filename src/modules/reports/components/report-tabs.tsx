"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";
import { reportTab, reportTabs } from "./report-tab";

/** The parts of the reports page. An open version is a page of its own, with the way back. */
export function ReportTabs() {
  const t = useTranslations("ReportsUI");
  const tab = reportTab(useSearchParams().get("tab"));
  if (usePathname() !== "/app/reports") return null;
  return (
    <AreaNav
      label={t("title")}
      items={reportTabs.map((item) => ({
        href: item === "build" ? "/app/reports" : `/app/reports?tab=${item}`,
        label: t(`tab_${item}`),
        current: tab === item,
      }))}
    />
  );
}

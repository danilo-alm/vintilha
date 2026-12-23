"use client";

import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";

const tabs = [
  ["", "tab_overview"],
  ["budgets", "tab_budgets"],
  ["agenda", "nav_agenda"],
  ["goals", "nav_goals"],
  ["projection", "nav_projection"],
] as const;
/** One word each, so that the five fit on a phone; the page title carries the full name. */
export function PlanningTabs({
  current,
}: {
  current: (typeof tabs)[number][0];
}) {
  const t = useTranslations("Planning");
  return (
    <AreaNav
      label={t("sections")}
      items={tabs.map(([tab, name]) => ({
        href: `/app/planning${tab ? `/${tab}` : ""}`,
        label: t(name),
        current: current === tab,
      }))}
    />
  );
}

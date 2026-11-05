import { getTranslations } from "next-intl/server";
import {
  CalendarDays,
  LayoutGrid,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { SegmentedNav } from "@/components/ui/segmented-nav";

const tabs = [
  ["", LayoutGrid],
  ["budgets", Wallet],
  ["agenda", CalendarDays],
  ["goals", PiggyBank],
  ["projection", TrendingUp],
] as const;
export async function PlanningTabs({
  current,
}: {
  current: (typeof tabs)[number][0];
}) {
  const t = await getTranslations("Planning");
  return (
    <SegmentedNav
      className="mb-4"
      variant="tabs"
      label={t("sections")}
      items={tabs.map(([tab, icon]) => ({
        href: `/app/planning${tab ? `/${tab}` : ""}`,
        label: t(`tab_${tab || "overview"}`),
        current: current === tab,
        icon,
      }))}
    />
  );
}

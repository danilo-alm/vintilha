"use client";

import { useTranslations } from "next-intl";
import { Mails, Target } from "lucide-react";
import { SegmentedNav } from "@/components/ui/segmented-nav";

/** Limits and envelopes are two optional ways of budgeting, side by side. */
export function BudgetMethodNav({
  current,
  month,
}: {
  current: "limits" | "envelopes";
  month?: string;
}) {
  const x = useTranslations("PlanningExtras");
  const query = month ? `?month=${month}` : "";
  return (
    <SegmentedNav
      label={x("methodLabel")}
      scroll={false}
      items={[
        {
          href: `/app/planning/budgets${query}`,
          label: x("methodLimits"),
          current: current === "limits",
          icon: Target,
        },
        {
          href: `/app/planning/budgets/envelopes${query}`,
          label: x("methodEnvelopes"),
          current: current === "envelopes",
          icon: Mails,
        },
      ]}
    />
  );
}

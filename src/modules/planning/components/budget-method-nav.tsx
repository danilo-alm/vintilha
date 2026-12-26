"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { PlanningTools } from "./planning-head";

/** Limits and envelopes are two optional ways of budgeting, side by side. */
export function BudgetMethodNav({
  current,
  month,
  fill,
}: {
  current: "limits" | "envelopes";
  month?: string;
  fill?: boolean;
}) {
  const x = useTranslations("PlanningExtras");
  const query = month ? `?month=${month}` : "";
  return (
    <SegmentedNav
      label={x("methodLabel")}
      scroll={false}
      fill={fill}
      items={[
        {
          href: `/app/planning/budgets${query}`,
          label: x("methodLimits"),
          current: current === "limits",
        },
        {
          href: `/app/planning/budgets/envelopes${query}`,
          label: x("methodEnvelopes"),
          current: current === "envelopes",
        },
      ]}
    />
  );
}

/** The month, the way of budgeting and what can be created, on the line of the strip. */
export function BudgetHead({
  current,
  month,
  chosen,
  create,
}: {
  current: "limits" | "envelopes";
  month: string;
  /** The month came from the address: the other way opens on the same one. */
  chosen: boolean;
  /** The create button; `short` for the narrow row. */
  create: (short: boolean) => ReactNode;
}) {
  const nav = { current, month: chosen ? month : undefined };
  const switcher = (
    <MonthSwitcher
      heading
      month={month}
      basePath={`/app/planning/budgets${current === "envelopes" ? "/envelopes" : ""}`}
    />
  );
  return (
    <PlanningTools
      tools={
        <>
          {switcher}
          <BudgetMethodNav {...nav} />
          {create(false)}
        </>
      }
      compact={
        <>
          <div className="flex items-center justify-between gap-3">
            {switcher}
            {create(true)}
          </div>
          <div className="mt-2">
            <BudgetMethodNav {...nav} fill />
          </div>
        </>
      }
    />
  );
}

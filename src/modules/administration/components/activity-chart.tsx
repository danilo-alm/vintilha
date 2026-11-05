"use client";
import { useFormatter, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Disclosure } from "@/components/ui/disclosure";
import { Skeleton } from "@/components/ui/skeleton";
import { TableFrame } from "@/components/ui/table-frame";
import { useHydrated } from "@/lib/use-hydrated";
import { auditCategories } from "../domain/audit";
import type { AdministrationOverview } from "../application/administration";

const tickStyle = { fill: "var(--muted-foreground)", fontSize: 11 };
const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--divider)",
  borderRadius: 8,
  color: "var(--foreground)",
  fontSize: 12,
};
const fills = {
  accounts: "var(--chart-audit-accounts)",
  security: "var(--chart-audit-security)",
  access: "var(--chart-audit-access)",
};
/** Noon keeps a plain date on its own day in any time zone the interface is configured with. */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** Volume of the trail by day. Stacks one category per color; legend and table carry identity too. */
export function ActivityChart({
  activity,
}: {
  activity: AdministrationOverview["activity"];
}) {
  const t = useTranslations("Administration"),
    format = useFormatter(),
    ready = useHydrated();
  const totals = Object.fromEntries(
    auditCategories.map((category) => [
      category,
      activity.reduce((sum, day) => sum + day[category], 0),
    ]),
  ) as Record<(typeof auditCategories)[number], number>;
  const total = auditCategories.reduce((sum, c) => sum + totals[c], 0);
  const label = (day: string) =>
    format.dateTime(noon(day), { day: "2-digit", month: "2-digit" });
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-4">
        {auditCategories.map((category) => (
          <li key={category} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px]"
              style={{ background: fills[category] }}
            />
            <span className="text-muted-foreground">
              {t(`categories.${category}`)}
            </span>
            <span className="font-semibold tabular-nums">
              {format.number(totals[category])}
            </span>
          </li>
        ))}
      </ul>
      <div
        role="img"
        aria-label={t("activitySummary", { total, days: activity.length })}
        className="h-56"
      >
        {ready ? (
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            initialDimension={{ width: 400, height: 224 }}
          >
            <BarChart
              data={activity}
              accessibilityLayer={false}
              barCategoryGap="24%"
              margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--divider)" vertical={false} />
              <XAxis
                dataKey="day"
                tickFormatter={label}
                tick={tickStyle}
                tickLine={false}
                axisLine={{ stroke: "var(--divider)" }}
                minTickGap={24}
              />
              <YAxis
                width={28}
                allowDecimals={false}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "var(--subtle)" }}
                labelFormatter={(day) =>
                  format.dateTime(noon(String(day)), { dateStyle: "medium" })
                }
              />
              {auditCategories.map((category) => (
                <Bar
                  key={category}
                  dataKey={category}
                  name={t(`categories.${category}`)}
                  stackId="events"
                  fill={fills[category]}
                  stroke="var(--card)"
                  strokeWidth={1}
                  radius={3}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Skeleton className="h-full w-full rounded-lg" />
        )}
      </div>
      <Disclosure summary={t("activityValues")} className="mt-2">
        <TableFrame label={t("activity")}>
          <table className="data-table">
            <caption className="sr-only">{t("activity")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("day")}</th>
                {auditCategories.map((category) => (
                  <th key={category} scope="col" className="num">
                    {t(`categories.${category}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activity.map((day) => (
                <tr key={day.day}>
                  <th scope="row" className="whitespace-nowrap">
                    {label(day.day)}
                  </th>
                  {auditCategories.map((category) => (
                    <td key={category} className="num">
                      {format.number(day[category])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </Disclosure>
    </div>
  );
}

"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChartBar, EyeOff, type LucideIcon } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Badge } from "@/components/ui/badge";
import { Disclosure } from "@/components/ui/disclosure";
import { IconTile } from "@/components/ui/icon-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { TableFrame } from "@/components/ui/table-frame";
import { useHydrated } from "@/lib/use-hydrated";
import {
  formatMoney,
  MoneyValue,
} from "@/modules/transactions/components/money-value";

const tickStyle = { fill: "var(--muted-foreground)", fontSize: 11 };
const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--divider)",
  borderRadius: 8,
  color: "var(--foreground)",
  fontSize: 12,
};
const valueLink =
  "inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0";

function ChartNote({
  icon,
  title,
  note,
  height,
}: {
  icon: LucideIcon;
  title: string;
  note?: string;
  height: string;
}) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-divider px-3 text-center ${height}`}
    >
      <IconTile icon={icon} tone="neutral" size="sm" />
      <p className="text-[13px] font-medium">{title}</p>
      {note && (
        <p className="max-w-xs text-xs leading-4 text-muted-foreground">
          {note}
        </p>
      )}
    </div>
  );
}

function useCompact() {
  const locale = useLocale();
  return (value: number) =>
    new Intl.NumberFormat(locale, {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
}

function ChartBox({
  height,
  name,
  children,
}: {
  height: string;
  name: string;
  children: ReactNode;
}) {
  const ready = useHydrated();
  return (
    <div
      className={`min-w-0 ${height}`}
      aria-hidden="true"
      data-chart-graphic={name}
    >
      {ready ? children : <Skeleton className="size-full" />}
    </div>
  );
}

export interface MonthPoint {
  month: string;
  income: string;
  expense: string;
  incomeHref: string | null;
  expenseHref: string | null;
}

/** Last months, for trend. Amounts stay exact: numbers here are SVG coordinates only. */
export function MonthlyChart({ points }: { points: MonthPoint[] }) {
  const t = useTranslations("OverviewExtras");
  const charts = useTranslations("FunctionalUI");
  const flow = useTranslations("LedgerFlow");
  const locale = useLocale();
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const tick = useCompact();
  const monthName = (month: string) =>
    format.dateTime(new Date(`${month}-15T12:00:00Z`), {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  if (hidden)
    return (
      <ChartNote icon={EyeOff} title={charts("chartsHidden")} height="h-44" />
    );
  if (!points.length)
    return (
      <ChartNote
        icon={ChartBar}
        title={charts("noMonthlyTitle")}
        note={charts("noMonthlyData")}
        height="h-44"
      />
    );
  const data = points.map((point) => ({
    ...point,
    label: monthName(point.month),
    incomePlot: Number(point.income),
    expensePlot: Number(point.expense),
  }));
  return (
    <>
      <ChartBox height="h-44" name="overview-monthly">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 400, height: 176 }}
        >
          <BarChart
            data={data}
            accessibilityLayer={false}
            barCategoryGap="28%"
            barGap={2}
            margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke="var(--divider)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={tickStyle}
              tickLine={false}
              axisLine={{ stroke: "var(--divider)" }}
            />
            <YAxis
              width={52}
              tickFormatter={tick}
              tick={tickStyle}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "var(--subtle)" }}
              formatter={(_value, _name, item) => {
                const point = item.payload as MonthPoint;
                const key =
                  item.dataKey === "incomePlot" ? "income" : "expense";
                return [formatMoney(point[key], locale), flow(key)];
              }}
            />
            <Bar
              dataKey="incomePlot"
              name={flow("income")}
              fill="var(--chart-income)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
            <Bar
              dataKey="expensePlot"
              name={flow("expense")}
              fill="var(--chart-expense)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>
      <Disclosure summary={charts("chartValues")} className="mt-2">
        <TableFrame label={t("monthlyTitle")}>
          <table className="data-table">
            <caption className="sr-only">{t("monthlyTitle")}</caption>
            <thead>
              <tr>
                <th scope="col">{charts("month")}</th>
                <th scope="col" className="num">
                  {flow("income")}
                </th>
                <th scope="col" className="num">
                  {flow("expense")}
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.month}>
                  <th scope="row" className="whitespace-nowrap">
                    {monthName(point.month)}
                  </th>
                  {(["income", "expense"] as const).map((kind) => {
                    const href =
                      kind === "income" ? point.incomeHref : point.expenseHref;
                    return (
                      <td key={kind} className="num whitespace-nowrap">
                        {href ? (
                          <Link
                            className={valueLink}
                            href={href}
                            aria-label={charts("openMonth", {
                              month: monthName(point.month),
                              kind: flow(kind),
                            })}
                          >
                            <MoneyValue value={point[kind]} />
                          </Link>
                        ) : (
                          <MoneyValue value={point[kind]} tone="auto" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </Disclosure>
    </>
  );
}

export interface NetWorthPoint {
  date: string;
  total: string;
  limited: boolean;
}

/** Small trend line. A hollow marker sets apart the points whose total leaves something out. */
export function NetWorthChart({ points }: { points: NetWorthPoint[] }) {
  const t = useTranslations("OverviewExtras");
  const charts = useTranslations("FunctionalUI");
  const locale = useLocale();
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const tick = useCompact();
  const label = (date: string, style: "short" | "long" = "short") =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      month: style,
      year: style === "short" ? "2-digit" : "numeric",
      timeZone: "UTC",
    });
  const anyLimited = points.some((point) => point.limited);
  const data = points.map((point) => ({
    ...point,
    label: label(point.date),
    plot: Number(point.total),
  }));
  return (
    <>
      {hidden ? (
        <ChartNote icon={EyeOff} title={charts("chartsHidden")} height="h-36" />
      ) : (
        <ChartBox height="h-36" name="overview-net-worth">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            initialDimension={{ width: 400, height: 144 }}
          >
            <LineChart
              data={data}
              accessibilityLayer={false}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--divider)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={tickStyle}
                tickLine={false}
                axisLine={{ stroke: "var(--divider)" }}
              />
              <YAxis
                width={52}
                tickFormatter={tick}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
                domain={["auto", "auto"]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ stroke: "var(--input)" }}
                formatter={(_value, _name, item) => {
                  const point = item.payload as NetWorthPoint;
                  return [
                    formatMoney(point.total, locale),
                    point.limited ? t("netWorthLimitedShort") : t("netWorth"),
                  ];
                }}
              />
              <Line
                type="linear"
                dataKey="plot"
                stroke="var(--chart-category)"
                strokeWidth={2}
                isAnimationActive={false}
                dot={({ cx, cy, payload, index }) => (
                  <circle
                    key={index}
                    cx={cx}
                    cy={cy}
                    r={(payload as NetWorthPoint).limited ? 4 : 3}
                    strokeWidth={2}
                    stroke="var(--chart-category)"
                    fill={
                      (payload as NetWorthPoint).limited
                        ? "var(--card)"
                        : "var(--chart-category)"
                    }
                  />
                )}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
      {anyLimited && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
          <span
            aria-hidden="true"
            className="mt-0.5 size-2.5 shrink-0 rounded-full border-2 border-[var(--chart-category)] bg-card"
          />
          {t("netWorthLimitedNote")}
        </p>
      )}
      <Disclosure summary={charts("chartValues")} className="mt-2">
        <TableFrame label={t("netWorth")}>
          <table className="data-table">
            <caption className="sr-only">{t("netWorth")}</caption>
            <thead>
              <tr>
                <th scope="col">{charts("month")}</th>
                <th scope="col" className="num">
                  {t("netWorth")}
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date}>
                  <th scope="row">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {label(point.date, "long")}
                      {point.limited && (
                        <Badge tone="warning">{t("limitedBadge")}</Badge>
                      )}
                    </span>
                  </th>
                  <td className="num whitespace-nowrap">
                    <MoneyValue value={point.total} tone="auto" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </Disclosure>
    </>
  );
}

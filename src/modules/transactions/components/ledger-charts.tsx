"use client";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { withMinusSign } from "@/lib/format-money";
import { EyeOff } from "lucide-react";
import { ResultIcon, type IconComponent } from "@/components/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import {
  bandAxis,
  chartMargin,
  chartTick,
  chartValues,
  clickableChart,
  pickedPoint,
  valueAxis,
} from "@/components/ui/chart-axis";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { TableFrame } from "@/components/ui/table-frame";
import { chartMonth } from "@/lib/chart-month";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import type {
  CategoryExpense,
  MonthlyMovements,
  movementCharts,
} from "../domain/charts";
import type { Filters } from "../contracts/validation";
import { uncategorizedCategory } from "../contracts/validation";
import { formatMoney, MoneyValue } from "./money-value";

/**
 * D-37: chart with nothing to plot. Baseline and "0" axis keep the page's layout stable and show
 * where the data will go; no month or category is invented to fill the frame.
 */
export function ChartFrame({
  icon,
  title,
  note,
  height,
}: {
  icon: IconComponent;
  title: string;
  note?: string;
  height: string;
}) {
  return (
    <div className={cn("relative", height)} role="status">
      <div aria-hidden="true" className="absolute inset-0 flex flex-col">
        {[0, 1, 2, 3].map((line) => (
          <div
            key={line}
            className="flex-1 border-t border-dashed border-divider"
          />
        ))}
        <div className="flex items-center gap-2 border-t border-input pt-1 text-xs text-muted-foreground tabular-nums">
          0
        </div>
      </div>
      <div className="absolute inset-0 flex items-center justify-center px-4 pb-5">
        <div className="flex flex-col items-center gap-1.5 rounded-lg bg-card px-3 py-2 text-center">
          <IconTile icon={icon} />
          <p className="text-[13px] font-medium">{title}</p>
          {note && (
            <p className="max-w-xs text-xs leading-4 text-muted-foreground">
              {note}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const nameOf = { income: "income", expense: "expenseTotal" } as const;

export function LedgerCharts({
  data,
  filters,
  className,
}: {
  data: ReturnType<typeof movementCharts>;
  filters: Filters;
  className?: string;
}) {
  const t = useTranslations("FunctionalUI");
  const flow = useTranslations("LedgerFlow");
  const locale = useLocale();
  const { hidden } = useFinancialPrivacy();
  const ready = useHydrated();
  const router = useRouter();
  const [showUncategorized, setShowUncategorized] = useState(true);
  // The records are in the list below: the page stays where it is.
  const open = (href: string) => router.push(href, { scroll: false });
  const monthName = (month: string) =>
    new Intl.DateTimeFormat(locale, {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${month}-01T00:00:00Z`));
  function monthHref(month: string, kind?: "income" | "expense") {
    const first = `${month}-01`;
    const date = new Date(`${month}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    date.setUTCDate(0);
    const last = date.toISOString().slice(0, 10);
    const query = filtersQuery(filters);
    query.set(
      "from",
      filters.from && filters.from > first ? filters.from : first,
    );
    query.set("to", filters.to && filters.to < last ? filters.to : last);
    if (kind) {
      query.set("kind", kind);
      query.set("status", "posted");
    }
    return `/app/transactions?${query}`;
  }
  function categoryHref(categoryId: string | null) {
    const query = filtersQuery(filters);
    query.set("kind", "expense");
    query.set("status", "posted");
    query.set("categoryId", categoryId ?? uncategorizedCategory);
    return `/app/transactions?${query}`;
  }
  const uncategorized = data.categories.some(
    (point) => point.categoryId === null,
  );
  const listed = showUncategorized
    ? data.categories
    : data.categories.filter((point) => point.categoryId !== null);
  // Numbers are SVG coordinates only. Exact amounts and evidence come from the server.
  const monthly = hidden
    ? []
    : data.monthly.map((point) => ({
        ...point,
        label: chartMonth(locale, point.month),
        incomePlot: Number(point.income),
        expensePlot: Number(point.expense),
      }));
  const categories = hidden
    ? []
    : listed.slice(0, 8).map((point) => ({
        ...point,
        label: point.name ?? flow("uncategorized"),
        plot: Number(point.amount),
      }));
  const tick = (value: number) =>
    withMinusSign(
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value),
    );
  const tooltipStyle = {
    background: "var(--card)",
    border: "1px solid var(--divider)",
    borderRadius: "var(--radius-lg)",
    color: "var(--foreground)",
    fontSize: 12,
  };
  const hiddenView = (
    <ChartFrame icon={EyeOff} title={t("chartsHidden")} height="h-56" />
  );
  const loading = <Skeleton className="size-full" />;
  const valueLink =
    "inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0";
  return (
    <div
      className={cn("grid items-start gap-3 xl:grid-cols-2", className)}
      data-ledger-charts
    >
      <Panel
        title={t("monthlyTitle")}
        actions={
          !hidden &&
          data.monthly.length > 0 && (
            <ul className="flex gap-3 text-xs text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--chart-income)]"
                />
                {flow("income")}
              </li>
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--chart-expense)]"
                />
                {flow("expenseTotal")}
              </li>
            </ul>
          )
        }
      >
        {hidden ? (
          hiddenView
        ) : !data.monthly.length ? (
          <ChartFrame
            icon={ResultIcon}
            title={t("noMonthlyTitle")}
            note={t("noMonthlyData")}
            height="h-56"
          />
        ) : (
          <>
            <div
              className="h-56 min-w-0"
              aria-hidden="true"
              data-chart-graphic="monthly"
            >
              {!ready ? (
                loading
              ) : (
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 400, height: 224 }}
                >
                  <BarChart
                    data={monthly}
                    accessibilityLayer={false}
                    barCategoryGap="28%"
                    barGap={2}
                    margin={chartMargin}
                    {...clickableChart}
                    onClick={(state) => {
                      const point = pickedPoint(data.monthly, state);
                      if (point) open(monthHref(point.month));
                    }}
                  >
                    <CartesianGrid stroke="var(--divider)" vertical={false} />
                    <XAxis dataKey="label" {...bandAxis} />
                    <YAxis {...valueAxis} tickFormatter={tick} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      cursor={{ fill: "var(--subtle)" }}
                      formatter={(_value, _name, item) => {
                        const point = item.payload as MonthlyMovements;
                        const key =
                          item.dataKey === "incomePlot" ? "income" : "expense";
                        return [
                          formatMoney(point[key], locale),
                          flow(nameOf[key]),
                        ];
                      }}
                    />
                    <Bar
                      dataKey="incomePlot"
                      name={flow("income")}
                      fill="var(--chart-income)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="expensePlot"
                      name={flow("expenseTotal")}
                      fill="var(--chart-expense)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className={chartValues}>
              <p className="mb-2 text-xs leading-4 text-muted-foreground">
                {t("chartScope")} {t("chartExactNote")}
              </p>
              <TableFrame label={t("monthlyTitle")}>
                <table className="data-table">
                  <caption className="sr-only">{t("monthlyTitle")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("month")}</th>
                      <th scope="col" className="num">
                        {flow("income")}
                      </th>
                      <th scope="col" className="num">
                        {flow("expenseTotal")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.monthly.map((point) => (
                      <tr key={point.month}>
                        <th scope="row">{monthName(point.month)}</th>
                        {(["income", "expense"] as const).map((kind) => (
                          <td key={kind} className="num">
                            {point[
                              kind === "income" ? "incomeIds" : "expenseIds"
                            ].length ? (
                              <Link
                                className={valueLink}
                                href={monthHref(point.month, kind)}
                                aria-label={t("openMonth", {
                                  month: monthName(point.month),
                                  kind: flow(nameOf[kind]),
                                })}
                              >
                                <MoneyValue value={point[kind]} />
                              </Link>
                            ) : (
                              <MoneyValue value={point[kind]} tone="auto" />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
            </div>
          </>
        )}
      </Panel>
      <Panel
        title={t("categoryTitle")}
        actions={
          !hidden &&
          uncategorized && (
            <Button
              variant={showUncategorized ? "ghost" : "soft"}
              size="sm"
              aria-pressed={!showUncategorized}
              onClick={() => setShowUncategorized(!showUncategorized)}
            >
              <EyeOff aria-hidden="true" />
              {t("hideUncategorized")}
            </Button>
          )
        }
      >
        {hidden ? (
          hiddenView
        ) : !listed.length ? (
          <ChartFrame
            icon={ResultIcon}
            title={t(uncategorized ? "onlyUncategorized" : "noExpenseTitle")}
            note={uncategorized ? undefined : t("noExpenseData")}
            height="h-56"
          />
        ) : (
          <>
            <div
              className="h-56 min-w-0"
              aria-hidden="true"
              data-chart-graphic="categories"
            >
              {!ready ? (
                loading
              ) : (
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 400, height: 224 }}
                >
                  <BarChart
                    data={categories}
                    layout="vertical"
                    accessibilityLayer={false}
                    barCategoryGap="24%"
                    margin={{ top: 0, right: 24, left: 0, bottom: 0 }}
                    {...clickableChart}
                    onClick={(state) => {
                      const point = pickedPoint(categories, state);
                      if (point) open(categoryHref(point.categoryId));
                    }}
                  >
                    <CartesianGrid stroke="var(--divider)" horizontal={false} />
                    <XAxis
                      {...bandAxis}
                      axisLine={false}
                      type="number"
                      tickFormatter={tick}
                    />
                    <YAxis
                      dataKey="label"
                      type="category"
                      width={100}
                      tick={chartTick}
                      tickLine={false}
                      axisLine={{ stroke: "var(--divider)" }}
                      tickFormatter={(value: string) =>
                        value.length > 14 ? `${value.slice(0, 13)}…` : value
                      }
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      cursor={{ fill: "var(--subtle)" }}
                      formatter={(_value, _name, item) => [
                        formatMoney(
                          (item.payload as CategoryExpense).amount,
                          locale,
                        ),
                        flow("expenseTotal"),
                      ]}
                    />
                    <Bar
                      dataKey="plot"
                      fill="var(--chart-category)"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={22}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className={chartValues}>
              <p className="mb-2 text-xs leading-4 text-muted-foreground">
                {t("categoryScope")} {t("chartExactNote")}
              </p>
              <TableFrame label={t("categoryTitle")}>
                <table className="data-table">
                  <caption className="sr-only">{t("categoryTitle")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{flow("categoryId")}</th>
                      <th scope="col" className="num">
                        BRL
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {listed.map((point) => (
                      <tr key={point.categoryId ?? "none"}>
                        <th scope="row" className="break-words">
                          {point.name ?? flow("uncategorized")}
                        </th>
                        <td className="num">
                          <Link
                            className={valueLink}
                            href={categoryHref(point.categoryId)}
                            aria-label={t("openCategory", {
                              category: point.name ?? flow("uncategorized"),
                            })}
                          >
                            <MoneyValue value={point.amount} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}

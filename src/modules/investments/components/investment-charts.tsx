"use client";
import { useLocale, useTranslations } from "next-intl";
import { withMinusSign } from "@/lib/format-money";
import { EyeOff } from "lucide-react";
import { InvestmentsIcon } from "@/components/icons";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { chartMargin, lineAxis, valueAxis } from "@/components/ui/chart-axis";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { chartMonth } from "@/lib/chart-month";
import { useHydrated } from "@/lib/use-hydrated";
import { ChartFrame } from "@/modules/transactions/components/ledger-charts";
import {
  formatMoney,
  MoneyValue,
} from "@/modules/transactions/components/money-value";

const seriesColor = "var(--chart-category)";
const tooltipBox =
  "rounded-lg border border-divider bg-card px-2.5 py-1.5 text-xs text-foreground shadow-sm";

interface Plot {
  date: string;
  value: string | null;
  partial: boolean;
  /** SVG coordinate only. Null leaves a gap: an unknown month is never drawn as zero. */
  plot: number | null;
  label: string;
}

const useChartFormat = () => {
  const locale = useLocale();
  return {
    locale,
    monthShort: (date: string) => chartMonth(locale, date),
    monthLong: (date: string) =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    tick: (value: number) =>
      withMinusSign(
        new Intl.NumberFormat(locale, {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(value),
      ),
  };
};

function MonthlyLine({ data }: { data: Plot[] }) {
  const { locale, tick, monthLong } = useChartFormat();
  const common = useTranslations("Common");
  const extras = useTranslations("InvestmentsExtras");
  const ready = useHydrated();
  if (!ready) return <Skeleton className="size-full" />;
  const crossesZero = data.some((point) => (point.plot ?? 0) < 0);
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={{ width: 400, height: 224 }}
    >
      <AreaChart data={data} accessibilityLayer={false} margin={chartMargin}>
        <CartesianGrid stroke="var(--divider)" vertical={false} />
        <XAxis dataKey="label" {...lineAxis} />
        <YAxis {...valueAxis} tickFormatter={tick} />
        {crossesZero && <ReferenceLine y={0} stroke="var(--input)" />}
        <Tooltip
          cursor={{ stroke: "var(--input)" }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Plot | undefined;
            if (!active || !point) return null;
            return (
              <div className={tooltipBox}>
                <p className="font-medium">{monthLong(point.date)}</p>
                {point.value === null ? (
                  <p className="text-muted-foreground">
                    {formatMoney("0.00", locale)} ({common("notCalculated")})
                  </p>
                ) : (
                  <p>{formatMoney(point.value, locale)}</p>
                )}
                {point.partial && (
                  <p className="text-muted-foreground">
                    {extras("partialPoint")}
                  </p>
                )}
              </div>
            );
          }}
        />
        <Area
          dataKey="plot"
          type="linear"
          stroke={seriesColor}
          strokeWidth={2}
          fill={seriesColor}
          fillOpacity={0.1}
          connectNulls={false}
          isAnimationActive={false}
          activeDot={{
            r: 5,
            fill: seriesColor,
            stroke: "var(--card)",
            strokeWidth: 2,
          }}
          dot={(props: {
            cx?: number;
            cy?: number;
            index?: number;
            payload?: Plot;
          }) => {
            const { cx, cy, index, payload } = props;
            if (cx == null || cy == null || payload?.plot == null)
              return <g key={index} />;
            return (
              <circle
                key={index}
                cx={cx}
                cy={cy}
                r={4}
                fill={payload.partial ? "var(--card)" : seriesColor}
                stroke={payload.partial ? seriesColor : "var(--card)"}
                strokeWidth={2}
              />
            );
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function PartialKey() {
  const extras = useTranslations("InvestmentsExtras");
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full border-2 border-[var(--chart-category)] bg-card"
      />
      {extras("partialPoint")}
    </span>
  );
}

const HiddenChart = () => {
  const t = useTranslations("FunctionalUI");
  return <ChartFrame icon={EyeOff} title={t("chartsHidden")} height="h-56" />;
};

export function PortfolioEvolutionChart({
  points,
}: {
  points: { date: string; value: string | null; partial: boolean }[];
}) {
  const shared = useTranslations("FunctionalUI");
  const extras = useTranslations("InvestmentsExtras");
  const { hidden } = useFinancialPrivacy();
  const { monthShort, monthLong } = useChartFormat();
  // Numbers are SVG coordinates only. Exact amounts come from the server.
  const data: Plot[] = hidden
    ? []
    : points.map((point) => ({
        ...point,
        plot: point.value === null ? null : Number(point.value),
        label: monthShort(point.date),
      }));
  const anyKnown = points.some((point) => point.value !== null);
  const anyPartial = points.some(
    (point) => point.partial && point.value !== null,
  );
  return (
    <Panel
      title={extras("evolutionTitle")}
      description={extras("evolutionNote")}
      actions={!hidden && anyPartial && <PartialKey />}
    >
      {hidden ? (
        <HiddenChart />
      ) : !anyKnown ? (
        <ChartFrame
          icon={InvestmentsIcon}
          title={extras("evolutionEmptyTitle")}
          note={extras("evolutionEmpty")}
          height="h-56"
        />
      ) : (
        <>
          <div
            className="h-56 min-w-0"
            aria-hidden="true"
            data-chart-graphic="portfolio"
          >
            <MonthlyLine data={data} />
          </div>
          {/* The exact figures stay for assistive technology; the chart carries the visual reading. */}
          <div className="sr-only">
            <p className="mb-2 text-xs leading-4 text-muted-foreground">
              {extras("gapNote")}
            </p>
            <table className="data-table">
              <caption className="sr-only">{extras("evolutionTitle")}</caption>
              <thead>
                <tr>
                  <th scope="col">{shared("month")}</th>
                  <th scope="col" className="num">
                    {extras("valueColumn")}
                  </th>
                  <th scope="col">{extras("coverage")}</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <th scope="row">{monthLong(point.date)}</th>
                    <td className="num">
                      <MoneyValue value={point.value} />
                    </td>
                    <td className="text-xs text-muted-foreground">
                      {extras(
                        point.value === null
                          ? "coverageNone"
                          : point.partial
                            ? "coveragePartial"
                            : "coverageFull",
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}

export function NetWorthChart({
  points,
}: {
  points: {
    date: string;
    cash: string;
    investments: string;
    otherAssets: string;
    liabilities: string;
    total: string;
    limitations: ("noReference" | "noQuote")[];
  }[];
}) {
  const shared = useTranslations("FunctionalUI");
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const { hidden } = useFinancialPrivacy();
  const { monthShort, monthLong } = useChartFormat();
  // A zero total built only from gaps is an unknown month, not a net worth of zero.
  const unknown = (point: (typeof points)[number]) =>
    point.limitations.length > 0 && /^-?0+(\.0+)?$/.test(point.total);
  const data: Plot[] = hidden
    ? []
    : points.map((point) => ({
        date: point.date,
        value: unknown(point) ? null : point.total,
        partial: point.limitations.length > 0,
        plot: unknown(point) ? null : Number(point.total),
        label: monthShort(point.date),
      }));
  const anyKnown = points.some((point) => !unknown(point));
  const anyPartial = points.some(
    (point) => !unknown(point) && point.limitations.length > 0,
  );
  return (
    <Panel
      className="mt-3"
      title={extras("netWorthChartTitle")}
      description={extras("netWorthChartNote")}
      actions={!hidden && anyPartial && <PartialKey />}
    >
      {hidden ? (
        <HiddenChart />
      ) : !anyKnown ? (
        <ChartFrame
          icon={InvestmentsIcon}
          title={extras("netWorthChartEmptyTitle")}
          note={extras("netWorthChartEmpty")}
          height="h-56"
        />
      ) : (
        <>
          <div
            className="h-56 min-w-0"
            aria-hidden="true"
            data-chart-graphic="net-worth"
          >
            <MonthlyLine data={data} />
          </div>
          {/* The exact figures stay for assistive technology; the chart carries the visual reading. */}
          <div className="sr-only">
            <p className="mb-2 text-xs leading-4 text-muted-foreground">
              {extras("gapNote")}
            </p>
            <table className="data-table">
              <caption className="sr-only">
                {extras("netWorthChartTitle")}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{shared("month")}</th>
                  <th scope="col" className="num">
                    {extras("netTotal")}
                  </th>
                  <th scope="col" className="num">
                    {t("nw_cash")}
                  </th>
                  <th scope="col" className="num">
                    {t("nw_investments")}
                  </th>
                  <th scope="col" className="num">
                    {t("nw_otherAssets")}
                  </th>
                  <th scope="col" className="num">
                    {t("nw_liabilities")}
                  </th>
                  <th scope="col">{extras("coverage")}</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <th scope="row">{monthLong(point.date)}</th>
                    <td className="num font-medium">
                      <MoneyValue
                        value={unknown(point) ? null : point.total}
                        tone="auto"
                      />
                    </td>
                    <td className="num">
                      <MoneyValue value={point.cash} tone="auto" />
                    </td>
                    <td className="num">
                      <MoneyValue value={point.investments} tone="auto" />
                    </td>
                    <td className="num">
                      <MoneyValue value={point.otherAssets} tone="auto" />
                    </td>
                    <td className="num">
                      <MoneyValue value={point.liabilities} tone="auto" />
                    </td>
                    <td className="text-xs text-muted-foreground">
                      {point.limitations.length === 0
                        ? extras("coverageFull")
                        : unknown(point)
                          ? extras("coverageNone")
                          : point.limitations
                              .map((code) => extras(`coverageLimit_${code}`))
                              .join("; ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}

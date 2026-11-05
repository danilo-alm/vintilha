"use client";
import { useLocale, useTranslations } from "next-intl";
import { ChartBar, ChartLine, EyeOff } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { TableFrame } from "@/components/ui/table-frame";
import { useHydrated } from "@/lib/use-hydrated";
import { ChartFrame } from "@/modules/transactions/components/ledger-charts";
import {
  formatMoney,
  MoneyValue,
} from "@/modules/transactions/components/money-value";

const seriesColor = "var(--chart-category)";
const tickStyle = { fill: "var(--muted-foreground)", fontSize: 11 };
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
    monthShort: (date: string) =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    monthLong: (date: string) =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    tick: (value: number) =>
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value),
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
      <AreaChart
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
          minTickGap={12}
          interval="preserveEnd"
        />
        <YAxis
          width={56}
          tickFormatter={tick}
          tick={tickStyle}
          tickLine={false}
          axisLine={false}
        />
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
          icon={ChartLine}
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
          <Disclosure summary={shared("chartValues")} className="mt-2">
            <p className="mb-2 text-xs leading-4 text-muted-foreground">
              {extras("gapNote")} {shared("chartExactNote")}
            </p>
            <TableFrame label={extras("evolutionTitle")}>
              <table className="data-table">
                <caption className="sr-only">
                  {extras("evolutionTitle")}
                </caption>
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
            </TableFrame>
          </Disclosure>
        </>
      )}
    </Panel>
  );
}

export function AllocationChart({
  items,
  total,
  excluded,
}: {
  items: { assetClass: string; value: string }[];
  total: string | null;
  /** Assets with a position and no quote: they stay out instead of counting as zero. */
  excluded: number;
}) {
  const t = useTranslations("Investments");
  const shared = useTranslations("FunctionalUI");
  const extras = useTranslations("InvestmentsExtras");
  const { hidden } = useFinancialPrivacy();
  const ready = useHydrated();
  const { locale } = useChartFormat();
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  // Numbers are for the bar length and the displayed share; amounts stay as exact strings.
  const shareOf = (value: string) =>
    total && Number(total) > 0 ? Number(value) / Number(total) : 0;
  const className = (assetClass: string) => t(`class_${assetClass as "fii"}`);
  const data = hidden
    ? []
    : items.map((item) => ({
        ...item,
        label: className(item.assetClass),
        plot: shareOf(item.value),
        shareLabel: percent.format(shareOf(item.value)),
      }));
  return (
    <Panel
      title={extras("allocationTitle")}
      description={extras("allocationNote")}
    >
      {hidden ? (
        <HiddenChart />
      ) : items.length === 0 ? (
        <ChartFrame
          icon={ChartBar}
          title={extras("allocationEmptyTitle")}
          note={extras("allocationEmpty")}
          height="h-56"
        />
      ) : (
        <>
          <div
            className="h-56 min-w-0"
            aria-hidden="true"
            data-chart-graphic="allocation"
          >
            {!ready ? (
              <Skeleton className="size-full" />
            ) : (
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 400, height: 224 }}
              >
                <BarChart
                  data={data}
                  layout="vertical"
                  accessibilityLayer={false}
                  barCategoryGap="24%"
                  margin={{ top: 0, right: 48, left: 0, bottom: 0 }}
                >
                  <XAxis type="number" hide domain={[0, 1]} />
                  <YAxis
                    dataKey="label"
                    type="category"
                    width={84}
                    tick={tickStyle}
                    tickLine={false}
                    axisLine={{ stroke: "var(--divider)" }}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--subtle)" }}
                    content={({ active, payload }) => {
                      const point = payload?.[0]?.payload as
                        (typeof data)[number] | undefined;
                      if (!active || !point) return null;
                      return (
                        <div className={tooltipBox}>
                          <p className="font-medium">{point.label}</p>
                          <p>
                            {formatMoney(point.value, locale)} ·{" "}
                            {point.shareLabel}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="plot"
                    fill={seriesColor}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="shareLabel"
                      position="right"
                      fill="var(--foreground)"
                      fontSize={12}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          {excluded > 0 && (
            <Notice tone="warning" className="mt-2">
              {extras("allocationPartial", { count: excluded })}
            </Notice>
          )}
          <Disclosure summary={shared("chartValues")} className="mt-2">
            <TableFrame label={extras("allocationTitle")}>
              <table className="data-table">
                <caption className="sr-only">
                  {extras("allocationTitle")}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{extras("assetClassColumn")}</th>
                    <th scope="col" className="num">
                      {extras("valueColumn")}
                    </th>
                    <th scope="col" className="num">
                      {extras("share")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.assetClass}>
                      <th scope="row">{className(item.assetClass)}</th>
                      <td className="num">
                        <MoneyValue value={item.value} />
                      </td>
                      <td className="num">
                        {percent.format(shareOf(item.value))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableFrame>
          </Disclosure>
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
          icon={ChartLine}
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
          <Disclosure summary={shared("chartValues")} className="mt-2">
            <p className="mb-2 text-xs leading-4 text-muted-foreground">
              {extras("gapNote")} {shared("chartExactNote")}
            </p>
            <TableFrame label={extras("netWorthChartTitle")}>
              <table className="data-table min-w-[52rem]">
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
            </TableFrame>
          </Disclosure>
        </>
      )}
    </Panel>
  );
}

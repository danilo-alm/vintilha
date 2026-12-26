"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { withMinusSign } from "@/lib/format-money";
import { EyeOff, Tag } from "lucide-react";
import { InvestmentsIcon } from "@/components/icons";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Amount } from "@/components/financial/amount";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { HelpPopover } from "@/components/ui/help-popover";
import { Panel } from "@/components/ui/panel";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { chartMargin, lineAxis, valueAxis } from "@/components/ui/chart-axis";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { ChartFrame } from "@/modules/transactions/components/ledger-charts";
import {
  formatMoney,
  MoneyValue,
} from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type {
  InvestmentMarket,
  MarketIneligibility,
  QuoteRecordItem,
} from "../application/market";
import { windowChange } from "../domain/market";
import type { MarketHistoryView } from "@/modules/market-data/application/market-data";
import {
  marketWindows,
  quoteSourceLabel,
  type MarketRange,
} from "./market-windows";

export type AssetMarketView = Awaited<ReturnType<InvestmentMarket["asset"]>>;
type EligibleView = Extract<AssetMarketView, { eligible: true }>;
type RecordResult = {
  items: QuoteRecordItem[];
  counts: {
    recorded: number;
    kept: number;
    notFound: number;
    unavailable: number;
  };
};

const marketZone = "America/Sao_Paulo";
const recordEndpoint = "/api/investments/market-quotes";

function useMarketFormat() {
  const locale = useLocale();
  return {
    locale,
    /** A session date (YYYY-MM-DD) read as a calendar day, whatever the viewer's zone. */
    day: (date: string) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    dayShort: (date: string) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    /** The exchange's clock: the instant the delayed price refers to. */
    instant: (iso: string) =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: marketZone,
      }).format(new Date(iso)),
    relative: (iso: string) => {
      const seconds = Math.round((Date.parse(iso) - Date.now()) / 1000);
      const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      const abs = Math.abs(seconds);
      if (abs < 60) return format.format(0, "second");
      if (abs < 3600) return format.format(Math.round(seconds / 60), "minute");
      if (abs < 86_400)
        return format.format(Math.round(seconds / 3600), "hour");
      return format.format(Math.round(seconds / 86_400), "day");
    },
    percent: (points: string) =>
      withMinusSign(
        new Intl.NumberFormat(locale, {
          style: "percent",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
          signDisplay: "exceptZero",
        }).format(Number(points) / 100),
      ),
  };
}

/** Screen names of the quote sources the application writes itself. */
export function useQuoteSourceLabel(marketSource: string) {
  const t = useTranslations("InvestmentsMarket");
  return (source: string) =>
    quoteSourceLabel(source, marketSource, {
      market: t("sourceMarket"),
      operation: t("sourceOperation"),
      connection: t("sourceConnection"),
    });
}

type PanelState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; view: AssetMarketView };

async function readMarket(
  assetId: string,
  signal: AbortSignal,
): Promise<PanelState> {
  try {
    const response = await fetch(`/api/investments/assets/${assetId}/market`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return { status: "failed" };
    return {
      status: "ready",
      view: (await response.json()) as AssetMarketView,
    };
  } catch {
    return { status: "failed" };
  }
}

/** Price column beside the chart once the card is wide enough; stacked below that. */
const heroGrid =
  "grid gap-x-6 gap-y-4 @2xl:grid-cols-[minmax(14rem,18rem)_minmax(0,1fr)]";

/**
 * The asset's delayed public market price, the page's main valuation reference: price, change,
 * delay and time on one side, the daily closes chart on the other. Fetched after mount, so a slow
 * provider never holds the page. The portfolio keeps using only the quotes the person records.
 */
export function MarketPanel({
  assetId,
  recordable = true,
  className,
}: {
  assetId: string;
  /** Archived assets take no new quotes: the price stays as context only. */
  recordable?: boolean;
  className?: string;
}) {
  const t = useTranslations("InvestmentsMarket");
  const [state, setState] = useState<PanelState>({ status: "loading" });
  // Each bump reads the view again: after a retry or after recording a quote.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readMarket(assetId, controller.signal).then((next) => {
      if (!controller.signal.aborted) setState(next);
    });
    return () => controller.abort();
  }, [assetId, attempt]);
  const load = () => setAttempt((value) => value + 1);
  const retry = () => {
    setState({ status: "loading" });
    load();
  };
  return (
    <Panel className={className} title={t("title")} description={t("help")}>
      <div className="@container">
        {state.status === "loading" ? (
          <MarketSkeleton />
        ) : state.status === "failed" ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-[13px] text-muted-foreground">
              {t("loadFailed")}
            </p>
            <Button variant="ghost" size="sm" onClick={retry}>
              {t("retry")}
            </Button>
          </div>
        ) : !state.view.eligible ? (
          <AbsentPrice note={t(`ineligible_${state.view.reason}`)} />
        ) : (
          <MarketDetails
            view={state.view}
            recordable={recordable}
            onRecorded={() => load()}
          />
        )}
      </div>
    </Panel>
  );
}

/** Same box model as the loaded hero, so the price and chart replace it without moving the page. */
function MarketSkeleton() {
  const t = useTranslations("InvestmentsMarket");
  return (
    <div role="status" aria-busy="true" className={heroGrid}>
      <span className="sr-only">{t("loading")}</span>
      <div className="min-w-0">
        <Skeleton className="h-4 w-40 max-w-full" />
        <Skeleton className="mt-2.5 h-9 w-44 max-w-full" />
        <Skeleton className="mt-2 h-4 w-56 max-w-full" />
        <Skeleton className="mt-5 h-8 w-48 max-w-full" />
      </div>
      <div className="min-w-0">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="mt-2 h-44 w-full @2xl:h-56" />
        <Skeleton className="mt-2 h-9 w-full" />
      </div>
    </div>
  );
}

/** A missing public price stays visually quiet, with the next step in words. */
function AbsentPrice({ note }: { note: string }) {
  return (
    <div className="min-w-0">
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        —
      </p>
      <p role="note" className="mt-0.5 text-xs leading-4 text-muted-foreground">
        {note}
      </p>
    </div>
  );
}

function MarketDetails({
  view,
  recordable,
  onRecorded,
}: {
  view: EligibleView;
  recordable: boolean;
  onRecorded: () => void;
}) {
  const t = useTranslations("InvestmentsMarket");
  const { instant, relative } = useMarketFormat();
  const { quote } = view;
  const found = quote.status === "found" ? quote : null;
  return (
    <div className={heroGrid}>
      <div className="flex min-w-0 flex-col">
        <p className="flex min-w-0 items-center gap-x-1.5 text-xs leading-4 text-muted-foreground">
          <span className="shrink-0 text-[13px] font-semibold text-foreground">
            {view.symbol}
          </span>
          {found?.quote.name && (
            <span className="min-w-0 truncate" title={found.quote.name}>
              {found.quote.name}
            </span>
          )}
        </p>
        {found ? (
          <>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-3xl leading-9 font-semibold tracking-tight tabular-nums">
                <MoneyValue
                  value={found.quote.price}
                  currency={found.quote.currency}
                />
              </span>
              {found.quote.changePercent != null && (
                <Change points={found.quote.changePercent} />
              )}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-4 text-muted-foreground">
              <Badge>{t("delayed")}</Badge>
              <span>
                {t("priceOf", { when: instant(found.quote.marketTime) })}
              </span>
              <span aria-hidden="true">·</span>
              <time dateTime={found.fetchedAt} title={instant(found.fetchedAt)}>
                {t("checked", { when: relative(found.fetchedAt) })}
              </time>
              {found.stale && <Badge tone="warning">{t("stale")}</Badge>}
            </p>
            {found.stale && found.failure && (
              <p className="mt-1 text-xs leading-4 text-muted-foreground">
                {t("staleBecause", { reason: t(`reason_${found.failure}`) })}
              </p>
            )}
          </>
        ) : (
          <div className="mt-1.5">
            <AbsentPrice
              note={
                quote.status === "not-found"
                  ? t("notFound", { symbol: view.symbol })
                  : t("unavailable", {
                      reason: t(
                        `reason_${quote.status === "unavailable" ? quote.failure : "provider-unavailable"}`,
                      ),
                    })
              }
            />
          </div>
        )}
        {recordable && found && (
          <RecordAction view={view} onRecorded={onRecorded} />
        )}
      </div>
      <DailyCloses history={view.history} symbol={view.symbol} />
    </div>
  );
}

function Change({
  points,
  label = "changeLabel",
}: {
  points: string;
  label?: "changeLabel" | "windowChangeLabel";
}) {
  const t = useTranslations("InvestmentsMarket");
  const common = useTranslations("Common");
  const { hidden } = useFinancialPrivacy();
  const { percent } = useMarketFormat();
  const value = Number(points);
  // With amounts hidden, color must not reveal the direction either.
  const tone = hidden
    ? "neutral"
    : value > 0
      ? "success"
      : value < 0
        ? "danger"
        : "neutral";
  return (
    <Badge tone={tone} className="text-xs">
      <span className="sr-only">{t(label)} </span>
      <Amount
        value={percent(points)}
        hidden={hidden}
        hiddenLabel={common("hiddenValue")}
      />
    </Badge>
  );
}

const trendColor = {
  up: "var(--success)",
  down: "var(--danger)",
  flat: "var(--chart-category)",
} as const;
const chartHeight = "h-44 @2xl:h-56";

function DailyCloses({
  history,
  symbol,
}: {
  history: MarketHistoryView;
  symbol: string;
}) {
  const t = useTranslations("InvestmentsMarket");
  const shared = useTranslations("FunctionalUI");
  const { hidden } = useFinancialPrivacy();
  const ready = useHydrated();
  const { day, dayShort, locale } = useMarketFormat();
  const captionId = useId();
  const rangeName = useId();
  const windows = marketWindows(
    history.status === "found" ? history.prices : [],
  );
  const [picked, setPicked] = useState<MarketRange | null>(null);
  // The widest window by default; a window the series no longer offers falls back to it.
  const selected =
    windows.find((w) => w.range === picked) ?? windows.at(-1) ?? null;
  if (history.status !== "found" || !selected)
    return (
      <EmptyState
        icon={InvestmentsIcon}
        heading="h3"
        className="gap-1 bg-transparent py-3"
        title={t("historyEmptyTitle")}
        description={
          history.status === "unavailable"
            ? t("historyUnavailable", {
                reason: t(`reason_${history.failure}`),
              })
            : history.status === "found" && history.prices.length > 0
              ? t("historyShort")
              : t("historyEmpty", { symbol })
        }
      />
    );
  const prices = selected.points;
  const first = prices[0]!;
  const last = prices.at(-1)!;
  const moved = windowChange(prices);
  const seriesColor = trendColor[moved?.trend ?? "flat"];
  let min = first;
  let max = first;
  for (const price of prices) {
    if (Number(price.close) < Number(min.close)) min = price;
    if (Number(price.close) > Number(max.close)) max = price;
  }
  // Numbers are SVG coordinates only; every amount shown comes from the exact string.
  const data = hidden
    ? []
    : prices.map((p) => ({
        date: p.date,
        close: p.close,
        plot: Number(p.close),
        label: dayShort(p.date),
      }));
  const stats = [
    { key: "first", label: t("first"), point: first },
    { key: "last", label: t("last"), point: last },
    { key: "min", label: t("min"), point: min },
    { key: "max", label: t("max"), point: max },
  ];
  return (
    <figure className="min-w-0" aria-labelledby={captionId}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-4">
          <span id={captionId} className="font-medium">
            {t("dailyCloses", { from: day(first.date), to: day(last.date) })}
          </span>
          {moved?.percent && (
            <Change points={moved.percent} label="windowChangeLabel" />
          )}
          <HelpPopover label={t("dailyClosesLabel")}>
            {t("adjustedNote")}
          </HelpPopover>
          {history.stale && <Badge tone="warning">{t("stale")}</Badge>}
        </div>
        {windows.length > 1 && (
          <SegmentedControl
            name={rangeName}
            aria-label={t("period")}
            value={selected.range}
            onValueChange={setPicked}
            options={windows.map(({ range }) => ({
              value: range,
              label: (
                <>
                  <span aria-hidden="true">{t(`range_${range}`)}</span>
                  <span className="sr-only">{t(`rangeName_${range}`)}</span>
                </>
              ),
            }))}
          />
        )}
      </div>
      {hidden ? (
        <ChartFrame
          icon={EyeOff}
          title={shared("chartsHidden")}
          height={chartHeight}
        />
      ) : (
        <div
          className={cn(chartHeight, "min-w-0")}
          aria-hidden="true"
          data-chart-graphic="market"
          data-trend={moved?.trend}
        >
          {!ready ? (
            <Skeleton className="size-full" />
          ) : (
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 600, height: 224 }}
            >
              <AreaChart
                data={data}
                accessibilityLayer={false}
                margin={chartMargin}
              >
                <CartesianGrid stroke="var(--divider)" vertical={false} />
                <XAxis dataKey="label" {...lineAxis} minTickGap={28} />
                <YAxis
                  {...valueAxis}
                  domain={["auto", "auto"]}
                  tickFormatter={(value: number) =>
                    new Intl.NumberFormat(locale, {
                      maximumFractionDigits: 2,
                    }).format(value)
                  }
                />
                <Tooltip
                  cursor={{ stroke: "var(--input)" }}
                  content={({ active, payload }) => {
                    const point = payload?.[0]?.payload as
                      (typeof data)[number] | undefined;
                    if (!active || !point) return null;
                    return (
                      <div className="rounded-lg border border-divider bg-card px-2.5 py-1.5 text-xs text-foreground shadow-sm">
                        <p className="font-medium">{day(point.date)}</p>
                        <p>{formatMoney(point.close, locale)}</p>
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
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{
                    r: 4,
                    fill: seriesColor,
                    stroke: "var(--card)",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
      <figcaption className="mt-2.5">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 @md:grid-cols-4">
          {stats.map(({ key, label, point }) => (
            <div key={key} className="min-w-0">
              <dt className="text-xs leading-4 text-muted-foreground">
                {label} · {dayShort(point.date)}
              </dt>
              <dd className="text-[13px] leading-5 font-medium">
                <MoneyValue value={point.close} />
              </dd>
            </div>
          ))}
        </dl>
      </figcaption>
    </figure>
  );
}

function RecordAction({
  view,
  onRecorded,
}: {
  view: EligibleView;
  onRecorded: () => void;
}) {
  const t = useTranslations("InvestmentsMarket");
  const investments = useTranslations("Investments");
  const { day } = useMarketFormat();
  const sourceLabel = useQuoteSourceLabel(view.source);
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const [outcome, setOutcome] = useState<QuoteRecordItem | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // The action disappears once recorded: keep focus on its result instead of losing it.
    if (outcome) status.current?.focus();
  }, [outcome]);
  const { candidate } = view;
  const nature = (value: string) =>
    investments(`nature_${value as "close"}`).toLowerCase();
  const result = outcome && (
    <p
      ref={status}
      tabIndex={-1}
      className="mb-1.5 rounded-sm text-xs leading-4 font-medium text-foreground"
    >
      {outcome.outcome === "recorded" || outcome.outcome === "kept"
        ? t(`outcome_${outcome.outcome}`, { date: day(outcome.date!) })
        : outcome.outcome === "not-found"
          ? t("outcome_not-found")
          : t("unavailable", {
              reason: t(`reason_${outcome.failure ?? "provider-unavailable"}`),
            })}
    </p>
  );
  return (
    <div className="mt-4 border-t border-divider pt-3">
      <div role="status" aria-live="polite">
        {result}
      </div>
      {candidate?.existing ? (
        <p className="flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
          <Tag aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span>
            {t("existingKept", {
              date: day(candidate.date),
              nature: nature(candidate.existing.nature),
            })}{" "}
            <span className="font-medium text-foreground">
              <MoneyValue value={candidate.existing.price} />
            </span>
            {candidate.existing.source &&
              ` · ${sourceLabel(candidate.existing.source)}`}
          </span>
        </p>
      ) : candidate ? (
        <div className={cn("flex flex-col gap-1.5", outcome && "mt-1.5")}>
          <Button
            variant="soft"
            size="sm"
            className="self-start"
            disabled={pending}
            aria-busy={pending}
            onClick={async () => {
              const answer = (await send(recordEndpoint, "POST", {
                assetIds: [view.assetId],
              })) as RecordResult | null;
              if (!answer) return;
              setOutcome(answer.items[0] ?? null);
              router.refresh();
              onRecorded();
            }}
          >
            <Tag aria-hidden="true" />
            {pending
              ? t("recording")
              : t("record", { date: day(candidate.date) })}
          </Button>
          <span className="text-xs leading-4 text-muted-foreground">
            {t("recordHint", { nature: nature(candidate.nature) })}
          </span>
        </div>
      ) : (
        !outcome && (
          <p className="text-xs leading-4 text-muted-foreground">
            {t("noCandidate")}
          </p>
        )
      )}
      <div className={cn(error && "mt-2")}>
        <MutationError
          error={error}
          reviewHref={`/app/investments/assets/${view.assetId}`}
        />
      </div>
    </div>
  );
}

/**
 * Compact market card for an asset without a public price (no ticker, unlisted, crypto) or an
 * installation without a market source, with the step that would give it a value.
 */
export function MarketIneligibleNote({
  reason,
  className,
}: {
  reason: MarketIneligibility | "not-configured";
  className?: string;
}) {
  const t = useTranslations("InvestmentsMarket");
  return (
    <Panel className={className} title={t("title")} description={t("help")}>
      <AbsentPrice
        note={
          reason === "not-configured"
            ? t("notConfigured")
            : t(`ineligible_${reason}`)
        }
      />
    </Panel>
  );
}

/**
 * Records the latest delayed market price of every listed asset with a position as the person's
 * quote for its day. A day that already has a quote keeps it.
 */
export function RecordMarketQuotesButton() {
  const t = useTranslations("InvestmentsMarket");
  const router = useRouter();
  const { pending, error, send } = useMutation();
  const [counts, setCounts] = useState<RecordResult["counts"] | null>(null);
  const parts = counts
    ? (
        [
          ["recorded", counts.recorded],
          ["kept", counts.kept],
          ["notFound", counts.notFound],
          ["unavailable", counts.unavailable],
        ] as const
      ).filter(([, count]) => count > 0)
    : [];
  return (
    <span className="inline-flex max-w-full flex-col items-end gap-1.5 max-[22.4rem]:-me-3 max-[22.4rem]:max-w-none">
      <span className="inline-flex max-w-full flex-wrap items-center justify-end gap-x-1 gap-y-1">
        <span
          role="status"
          aria-live="polite"
          className="text-xs leading-4 text-muted-foreground"
        >
          {counts &&
            (parts.length === 0
              ? t("summaryNone")
              : parts
                  .map(([key, count]) => t(`summary_${key}`, { count }))
                  .join(" · "))}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="max-[22.4rem]:px-2 max-[22.4rem]:[&_svg]:hidden"
          disabled={pending}
          aria-busy={pending}
          onClick={async () => {
            const answer = (await send(
              recordEndpoint,
              "POST",
              {},
            )) as RecordResult | null;
            if (!answer) return;
            setCounts(answer.counts);
            router.refresh();
          }}
        >
          <Tag aria-hidden="true" />
          {pending ? t("recording") : t("recordAll")}
        </Button>
        <HelpPopover label={t("recordAll")}>{t("recordAllHelp")}</HelpPopover>
      </span>
      <MutationError error={error} reviewHref="/app/investments" />
    </span>
  );
}

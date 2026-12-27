import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import { quoteSourceLabel } from "@/modules/investments/components/market-windows";
import {
  marketWindows,
  type MarketRange,
} from "@/modules/investments/components/market-windows";
import { windowChange } from "@/modules/investments/domain/market";
import type { MarketIneligibility } from "@/modules/investments/domain/market";
import { useWrite } from "~/data/use-write";
import { Segmented } from "~/forms/fields";
import { TrailChart } from "~/ui/charts";
import { Help } from "~/ui/help";
import { Badge, Button, Notice, Panel } from "~/ui/layout";
import { usePreferences } from "~/ui/preferences";
import { Money, Strong, Text, useMoney } from "~/ui/text";
import {
  useMarketFormat,
  type EligibleMarket,
  type MarketState,
} from "./market";
import { TextButton, ValueLine } from "./parts";

/** The public delayed price. The portfolio only uses the quotes that the person records. */
export function MarketPanel({
  state,
  ineligible,
  recordable,
  onRead,
}: {
  state: MarketState;
  ineligible: MarketIneligibility | null;
  recordable: boolean;
  onRead: () => void;
}) {
  const t = useTranslations("InvestmentsMarket");
  const view = state.status === "ready" ? state.view : null;
  const absent = ineligible
    ? t(`ineligible_${ineligible}`)
    : view && !view.configured
      ? t("notConfigured")
      : view && !view.eligible
        ? t(`ineligible_${view.reason}`)
        : null;
  return (
    <Panel title={t("title")}>
      {absent ? (
        <Text tone="muted-foreground">{absent}</Text>
      ) : state.status === "failed" ? (
        <View>
          <Text tone="muted-foreground">{t("loadFailed")}</Text>
          <TextButton title={t("retry")} onPress={onRead} />
        </View>
      ) : view?.eligible ? (
        <Details view={view} recordable={recordable} onRecorded={onRead} />
      ) : (
        <Text tone="muted-foreground">{t("loading")}</Text>
      )}
    </Panel>
  );
}

function Change({
  points,
  label,
}: {
  points: string;
  label: "changeLabel" | "windowChangeLabel";
}) {
  const t = useTranslations("InvestmentsMarket");
  const { hidden } = usePreferences();
  const { percent } = useMarketFormat();
  const value = Number(points);
  // With amounts hidden, the color says nothing either.
  const tone = hidden || !value ? "neutral" : value > 0 ? "success" : "danger";
  return (
    <View
      accessible
      accessibilityLabel={hidden ? undefined : `${t(label)} ${percent(points)}`}
    >
      <Badge tone={tone}>{hidden ? "••••" : percent(points)}</Badge>
    </View>
  );
}

function Details({
  view,
  recordable,
  onRecorded,
}: {
  view: EligibleMarket;
  recordable: boolean;
  onRecorded: () => void;
}) {
  const t = useTranslations("InvestmentsMarket");
  const { instant } = useMarketFormat();
  const { quote } = view;
  return (
    <View style={{ gap: spacing[3] }}>
      {quote.status === "found" ? (
        <View style={{ gap: 4 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Money
              value={quote.quote.price}
              currency={quote.quote.currency}
              size="title"
              weight="semibold"
            />
            {quote.quote.changePercent != null && (
              <Change points={quote.quote.changePercent} label="changeLabel" />
            )}
            <Badge tone={quote.stale ? "warning" : "neutral"}>
              {t(quote.stale ? "stale" : "delayed")}
            </Badge>
            <Help label={t("title")}>{t("help")}</Help>
          </View>
          <Text size="small" tone="muted-foreground">
            {t("priceOf", { when: instant(quote.quote.marketTime) })}
          </Text>
          {quote.stale && quote.failure && (
            <Text size="small" tone="muted-foreground">
              {t("staleBecause", { reason: t(`reason_${quote.failure}`) })}
            </Text>
          )}
        </View>
      ) : (
        <Text tone="muted-foreground">
          {quote.status === "not-found"
            ? t("notFound", { symbol: view.symbol })
            : t("unavailable", { reason: t(`reason_${quote.failure}`) })}
        </Text>
      )}
      <Closes view={view} />
      {recordable && quote.status === "found" && (
        <Record view={view} onRecorded={onRecorded} />
      )}
    </View>
  );
}

function Closes({ view: { history, symbol } }: { view: EligibleMarket }) {
  const t = useTranslations("InvestmentsMarket");
  const { day, dayShort } = useMarketFormat();
  const detail = useReadingDetail();
  const money = useMoney();
  const [picked, setPicked] = useState<MarketRange | null>(null);
  const windows = marketWindows(
    history.status === "found" ? history.prices : [],
  );
  const chosen =
    windows.find((item) => item.range === picked) ?? windows.at(-1);
  if (!chosen)
    return (
      <Text size="small" tone="muted-foreground">
        {history.status === "unavailable"
          ? t("historyUnavailable", { reason: t(`reason_${history.failure}`) })
          : history.status === "found" && history.prices.length > 0
            ? t("historyShort")
            : t("historyEmpty", { symbol })}
      </Text>
    );
  const { points } = chosen;
  const first = points[0]!;
  const last = points.at(-1)!;
  const moved = windowChange(points);
  const caption = t("dailyCloses", {
    from: day(first.date),
    to: day(last.date),
  });
  return (
    <View style={{ gap: spacing[2] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          justifyContent: "space-between",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            flexShrink: 1,
          }}
        >
          <Text weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
            {t("historyEmptyTitle")}
          </Text>
          <Help label={t("historyEmptyTitle")}>{t("adjustedNote")}</Help>
        </View>
        {moved?.percent && (
          <Change points={moved.percent} label="windowChangeLabel" />
        )}
      </View>
      {windows.length > 1 && (
        <Segmented
          label={t("period")}
          options={windows.map(({ range }) => ({
            value: range,
            label: t(`range_${range}`),
          }))}
          value={chosen.range}
          onChange={setPicked}
        />
      )}
      <TrailChart
        smooth
        height={150}
        label={caption}
        points={points.map((point, index) => ({
          x: index / (points.length - 1),
          value: point.close,
          mark: index === points.length - 1 ? "today" : "done",
          detail: detail(day(point.date), t("title"), money(point.close)),
        }))}
        axis={[
          { x: 0, text: dayShort(first.date) },
          { x: 1, text: dayShort(last.date) },
        ]}
      />
    </View>
  );
}

function Record({
  view,
  onRecorded,
}: {
  view: EligibleMarket;
  onRecorded: () => void;
}) {
  const t = useTranslations("InvestmentsMarket");
  const flow = useTranslations("LedgerFlow");
  const investments = useTranslations("Investments");
  const { day } = useMarketFormat();
  const { pending, error, send } = useWrite();
  const { candidate } = view;
  const nature = (value: "close" | "delayed" | "nav" | "manual") =>
    investments(`nature_${value}`).toLowerCase();
  if (!candidate)
    return (
      <Text size="small" tone="muted-foreground">
        {t("noCandidate")}
      </Text>
    );
  if (candidate.existing)
    return (
      <ValueLine
        label={t("existingKept", {
          date: day(candidate.date),
          nature: nature(candidate.existing.nature),
        })}
        help={
          candidate.existing.source
            ? quoteSourceLabel(candidate.existing.source, view.source, {
                market: t("sourceMarket"),
                operation: t("sourceOperation"),
                connection: t("sourceConnection"),
              })
            : undefined
        }
      >
        <Strong>
          <Money inline value={candidate.existing.price} />
        </Strong>
      </ValueLine>
    );
  return (
    <View style={{ gap: spacing[2] }}>
      <Button
        variant="soft"
        title={t("record", { date: day(candidate.date) })}
        pending={pending}
        onPress={async () => {
          const answer = await send("/api/investments/market-quotes", "POST", {
            assetIds: [view.assetId],
          });
          if (answer) onRecorded();
        }}
      />
      <Text size="small" tone="muted-foreground">
        {t("recordHint", { nature: nature(candidate.nature) })}
      </Text>
      {error && <Notice tone="danger">{flow(error)}</Notice>}
    </View>
  );
}

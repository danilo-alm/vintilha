import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { BalanceIcon, ImportsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { useInvestmentsHome } from "@/lib/entity-selectors";
import { MonthlyPanel } from "~/investments/monthly";
import { PercentValue, useShare, ValueLine } from "~/investments/parts";
import { openWeb } from "~/session/web";
import { useWrite } from "~/data/use-write";
import { ShareBar, stepTone } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { IconTile } from "~/ui/icon";
import {
  Anchor,
  Badge,
  BlockTitle,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Strong, Text } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useInvestmentsHome>["data"]>;
type View_ = Page["view"];

export default function Investments() {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const router = useRouter();
  const share = useShare();
  const query = useInvestmentsHome();
  const title = <Stack.Screen options={{ title: t("title") }} />;
  if (query.error)
    return (
      <>
        {title}
        <LoadError retry={query.retry} />
      </>
    );
  if (!query.data)
    return (
      <>
        {title}
        <Loading blocks={[230, 60, 260, 240]} />
      </>
    );
  const { view, series } = query.data;
  const held = new Set(view.holdings.map((holding) => holding.assetId));
  const unheld = view.assets.filter(
    (asset) => !asset.archived && !held.has(asset.id),
  );
  const archived = view.assets.filter((asset) => asset.archived);
  return (
    <>
      {title}

      <HeaderActions />
      <Screen>
        <Anchor style={{ gap: spacing[3] }}>
          <View style={{ gap: 2 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Text tone="muted-foreground">{t("marketValue")}</Text>
              <Help label={t("marketValue")}>{t("unrealizedExplain")}</Help>
            </View>
            <Money value={view.total} size="total" weight="semibold" />
            {view.unrealized !== null && (
              <Text>
                <Strong>
                  <Money inline value={view.unrealized} tone="auto" />
                </Strong>{" "}
                {extras("onCost")}
              </Text>
            )}
          </View>
          {view.allocation.length > 0 && (
            <View style={{ gap: 4 }}>
              <ShareBar
                size="lg"
                parts={view.allocation.map((item, index) => ({
                  key: item.assetClass,
                  share: item.share,
                  tone: stepTone(index),
                }))}
              />
              {view.allocation.map((item, index) => (
                <ValueLine
                  key={item.assetClass}
                  first={!index}
                  mark={stepTone(index)}
                  label={t(`class_${item.assetClass as "fii"}`)}
                  detail={share(item.share)}
                >
                  <Money value={item.value} weight="semibold" />
                </ValueLine>
              ))}
            </View>
          )}
        </Anchor>
        {view.partial && (
          <Notice tone="warning">
            {t("partialNote", { count: view.withoutPriceCount })}
          </Notice>
        )}
        <Card flush>
          <Row
            lead={<IconTile icon={BalanceIcon} />}
            title={t("netWorthLink")}
            href="/investments/net-worth"
          />
          <Row
            lead={<IconTile icon={ImportsIcon} />}
            title={extras("importOperations")}
            onPress={() => openWeb("/app/imports/new?target=operations")}
            last
          />
        </Card>
        {view.holdings.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            note={t("empty")}
            action={
              view.assets.length
                ? undefined
                : {
                    title: t("newAsset"),
                    onPress: () => router.push("/sheet/investments/assets/new"),
                  }
            }
          />
        ) : (
          <Positions view={view} />
        )}
        {unheld.length > 0 && (
          <Assets
            title={t("assets")}
            note={t("assetsWithoutPosition")}
            assets={unheld}
          />
        )}
        <MonthlyPanel
          title={extras("evolutionTitle")}
          note={extras("evolutionNote")}
          label={t("marketValue")}
          empty={{
            title: extras("evolutionEmptyTitle"),
            note: extras("evolutionEmpty"),
          }}
          points={series}
        />
        <Results view={view} />
        {archived.length > 0 && (
          <Assets
            title={t("archivedCount", { count: archived.length })}
            assets={archived}
          />
        )}
      </Screen>
      <FloatingAdd
        add={{ label: t("newAsset"), href: "/sheet/investments/assets/new" }}
      />
    </>
  );
}

function Assets({
  title,
  note,
  assets,
}: {
  title: string;
  note?: string;
  assets: View_["assets"];
}) {
  const t = useTranslations("Investments");
  return (
    <Panel title={title} note={note}>
      {assets.map((asset, index) => (
        <Row
          key={asset.id}
          inset={false}
          title={asset.name}
          note={[asset.ticker, t(`class_${asset.assetClass}`)]
            .filter(Boolean)
            .join(" · ")}
          href={`/investments/assets/${asset.id}`}
          last={index === assets.length - 1}
        />
      ))}
    </Panel>
  );
}

function Positions({ view }: { view: View_ }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const share = useShare();
  return (
    <Card flush>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: 18 }}>
        <BlockTitle title={extras("positionsTitle")} />
      </View>
      {view.holdings.map((holding) => {
        const asset = view.assets.find((item) => item.id === holding.assetId)!;
        return (
          <Row
            key={holding.assetId}
            href={`/investments/assets/${holding.assetId}`}
            title={
              <View style={{ gap: 6 }}>
                <View style={line}>
                  <Text
                    weight="medium"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {asset.name}
                  </Text>
                  {holding.value === null ? (
                    <Badge tone="warning">{t("noPrice")}</Badge>
                  ) : (
                    <Money
                      value={holding.value}
                      weight="semibold"
                      style={{ flexShrink: 0 }}
                    />
                  )}
                </View>
                <View style={line}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      flexShrink: 1,
                    }}
                  >
                    <Text
                      size="small"
                      tone="muted-foreground"
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {asset.ticker ?? t(`class_${asset.assetClass}`)}
                    </Text>
                    {holding.price && holding.priceStale && (
                      <Badge tone="warning">{t("stale")}</Badge>
                    )}
                  </View>
                  {holding.unrealized !== null && (
                    <Text
                      size="small"
                      tone="muted-foreground"
                      style={{ flexShrink: 0 }}
                    >
                      <Money inline value={holding.unrealized} tone="auto" />{" "}
                      {extras("onCost")}
                    </Text>
                  )}
                </View>
                {holding.share !== null && (
                  <View style={line}>
                    <View style={{ flex: 1 }}>
                      <ShareBar
                        size="sm"
                        parts={[
                          {
                            key: holding.assetId,
                            share: holding.share,
                            tone: "data-2",
                          },
                        ]}
                      />
                    </View>
                    <Text
                      size="small"
                      tone="muted-foreground"
                      accessibilityLabel={`${extras("weight")}: ${share(holding.share)}`}
                      style={{ minWidth: 34, textAlign: "right" }}
                    >
                      {share(holding.share)}
                    </Text>
                  </View>
                )}
              </View>
            }
          />
        );
      })}
      <RecordQuotes />
    </Card>
  );
}
const line = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: spacing[3],
} as const;

/** Writes the latest delayed price of each listed asset with a position as the quote of the day. */
function RecordQuotes() {
  const t = useTranslations("InvestmentsMarket");
  const shared = useTranslations("Shared");
  const flow = useTranslations("LedgerFlow");
  const { pending, error, send } = useWrite();
  const [counts, setCounts] = useState<Record<
    "recorded" | "kept" | "notFound" | "unavailable",
    number
  > | null>(null);
  const parts = (
    ["recorded", "kept", "notFound", "unavailable"] as const
  ).filter((key) => (counts?.[key] ?? 0) > 0);
  return (
    <View style={{ padding: spacing[4], gap: spacing[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Button
          variant="soft"
          title={t(pending ? "recording" : "recordAll")}
          pending={pending}
          style={{ flex: 1 }}
          onPress={async () => {
            const answer = await send(
              "/api/investments/market-quotes",
              "POST",
              {},
            );
            if (answer) setCounts(answer.counts);
          }}
        />
        <Help label={t("recordAll")}>{t("recordAllHelp")}</Help>
      </View>
      {counts && !error && (
        <Text
          size="small"
          tone="muted-foreground"
          accessibilityLiveRegion="polite"
        >
          {parts.length
            ? parts
                .map((key) => t(`summary_${key}`, { count: counts[key] }))
                .join(" · ")
            : t("summaryNone")}
        </Text>
      )}
      {error && (
        <Text size="small" tone="danger" accessibilityLiveRegion="polite">
          {error === "unavailable"
            ? shared("serviceDetail_market-data")
            : flow(error)}
        </Text>
      )}
    </View>
  );
}

function Results({ view }: { view: View_ }) {
  const extras = useTranslations("InvestmentsExtras");
  const format = useFormatter();
  const { performance } = view;
  const first = performance.firstFlowDate;
  const since =
    first &&
    format.dateTime(new Date(`${first}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const twr = !since
    ? extras("needOperations")
    : performance.twr !== null
      ? extras("twrSince", { date: since })
      : extras("twrNeedQuotes");
  const xirr = !since
    ? extras("needOperations")
    : performance.xirr !== null
      ? extras("xirrSince", { date: since })
      : view.partial
        ? extras("needQuotes", { count: view.withoutPriceCount })
        : extras("xirrNeedFlows");
  return (
    <Card>
      <BlockTitle title={extras("totalResult")}>
        <Help label={extras("totalResult")}>
          {extras("totalResultExplain")}
        </Help>
      </BlockTitle>
      <Money
        value={view.totalResult}
        size="title"
        weight="semibold"
        tone="auto"
      />
      {view.totalResult === null && (
        <Text size="small" tone="muted-foreground">
          {extras("totalResultMissing")}
        </Text>
      )}
      <View style={{ marginTop: spacing[2] }}>
        <ValueLine
          label={extras("realizedSales")}
          help={extras(
            view.realized === null ? "realizedMissing" : "realizedHint",
          )}
        >
          <Money value={view.realized} tone="auto" weight="semibold" />
        </ValueLine>
        <ValueLine label={extras("incomeIn", { year: view.date.slice(0, 4) })}>
          <Money value={view.incomeReceived} tone="auto" weight="semibold" />
        </ValueLine>
        <ValueLine
          label={extras("twr")}
          help={`${extras("twrExplain")} ${twr}`}
        >
          <PercentValue value={performance.twr} weight="semibold" />
        </ValueLine>
        <ValueLine
          label={extras("xirr")}
          help={`${extras("xirrExplain")} ${xirr}`}
        >
          <PercentValue value={performance.xirr} weight="semibold" />
        </ValueLine>
      </View>
    </Card>
  );
}

import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { AccountsIcon, DebtIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { useNetWorth } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { isUnknownNetWorth } from "@/modules/investments/domain/portfolio";
import { installmentsSum } from "@/modules/investments/read-models/investments";
import { MonthlyPanel } from "~/investments/monthly";
import {
  AddButton,
  TextButton,
  useDecimal,
  ValueLine,
} from "~/investments/parts";
import { ShareBar } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { IconTile } from "~/ui/icon";
import {
  Anchor,
  Badge,
  BlockTitle,
  Card,
  LoadError,
  Loading,
  Notice,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useNetWorth>["data"]>;
type Item = Page["view"]["items"][number];
const zero = /^-?0+(\.0+)?$/;

export default function NetWorth() {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const query = useNetWorth();
  const title = <Stack.Screen options={{ title: t("netWorthTitle") }} />;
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
        <Loading blocks={[280, 260, 160]} />
      </>
    );
  const { view, series } = query.data;
  const items = (side: Item["side"]) =>
    view.items.filter((item) => item.side === side && !item.archived);
  const debts = items("liability");
  const estimated = debts.filter(
    (item) => item.debt?.nature === "estimated",
  ).length;
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        <Position result={view.result} date={view.date} />
        {view.result.limitations.map((code) => (
          <Notice key={code} tone="warning">
            {t(`nwLimit_${code}`)}
          </Notice>
        ))}
        <MonthlyPanel
          title={extras("netWorthChartTitle")}
          note={extras("netWorthChartNote")}
          label={extras("netTotal")}
          empty={{
            title: extras("netWorthChartEmptyTitle"),
            note: extras("netWorthChartEmpty"),
          }}
          points={series.map((point) => ({
            date: point.date,
            value: isUnknownNetWorth(point) ? null : point.total,
            partial: point.limitations.length > 0,
          }))}
        />
        <Items
          title={t("group_assets")}
          empty={t("noItems_assets")}
          side="asset"
          items={items("asset")}
          schedules={view.debts}
        />
        <Items
          title={t("group_debts")}
          note={
            estimated > 0
              ? extras("debtsEstimatedNote", { count: estimated })
              : undefined
          }
          empty={t("noItems_debts")}
          side="liability"
          items={debts}
          schedules={view.debts}
        />
      </Screen>
      <FloatingAdd
        add={{ label: t("addItem"), href: "/sheet/investments/net-worth" }}
      />
    </>
  );
}

function Position({
  result,
  date,
}: {
  result: Page["view"]["result"];
  date: string;
}) {
  const t = useTranslations("OverviewExtras");
  const day = useDayMonth();
  const parts = (
    [
      ["cash", "positionCash", result.cash, "/accounts", "data-1"],
      [
        "investments",
        "positionInvestments",
        result.investments,
        "/investments",
        "data-2",
      ],
      ["goods", "positionGoods", result.otherAssets, undefined, "data-3"],
    ] as const
  ).filter(([key, , value]) => key === "cash" || !zero.test(value));
  const owes = !zero.test(result.liabilities);
  return (
    <Anchor style={{ gap: spacing[3] }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text tone="muted-foreground">{t("positionTotal")}</Text>
          <Help label={t("positionTotal")}>
            {`${t("positionNote")}${result.hasOverlaps ? ` ${t("positionOverlap")}` : ""}`}
          </Help>
        </View>
        <Money
          value={result.total}
          tone="auto"
          size="total"
          weight="semibold"
        />
        <Text size="small" tone="muted-foreground">
          {t("positionOn", { date: day(date) })}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <ShareBar
          size="lg"
          parts={parts.map(([key, , , , tone]) => ({
            key,
            share: result.shares[key] ?? 0,
            tone,
          }))}
        />
        {owes && (
          <ShareBar
            size="sm"
            parts={[
              {
                key: "debts",
                share: result.shares.debts ?? 0,
                tone: "chart-expense",
              },
            ]}
          />
        )}
        {parts.map(([key, label, value, href, tone], index) => (
          <ValueLine
            key={key}
            first={!index}
            mark={tone}
            label={t(label)}
            href={href}
          >
            <Money value={value} tone="auto" weight="semibold" />
          </ValueLine>
        ))}
        {owes && (
          <ValueLine mark="chart-expense" label={t("positionDebts")}>
            <Money value={result.liabilities} sign="minus" weight="semibold" />
          </ValueLine>
        )}
      </View>
    </Anchor>
  );
}

function Items({
  title,
  note,
  empty,
  side,
  items,
  schedules,
}: {
  title: string;
  note?: string;
  empty: string;
  side: Item["side"];
  items: readonly Item[];
  schedules: Page["view"]["debts"];
}) {
  const t = useTranslations("Investments");
  const router = useRouter();
  return (
    <Card flush>
      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingTop: 14,
          paddingBottom: items.length ? 0 : 18,
          gap: 8,
        }}
      >
        <BlockTitle title={title} note={note}>
          <AddButton
            label={`${t("addItem")}: ${title}`}
            onPress={() =>
              router.push(`/sheet/investments/net-worth?side=${side}`)
            }
          />
        </BlockTitle>
        {!items.length && <Text tone="muted-foreground">{empty}</Text>}
      </View>
      {items.map((item, index) => (
        <ItemRow
          key={item.id}
          item={item}
          schedule={schedules.find(({ id }) => id === item.id)?.schedule ?? []}
          last={index === items.length - 1}
        />
      ))}
    </Card>
  );
}

/** The item itself opens to be changed; a debt with terms also shows what is ahead of it. */
function ItemRow({
  item,
  schedule,
  last,
}: {
  item: Item;
  schedule: Page["view"]["debts"][number]["schedule"];
  last: boolean;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const format = useFormatter();
  const shortDay = useDayMonth();
  const decimal = useDecimal();
  const [open, setOpen] = useState(false);
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const terms = item.debt ?? null;
  const cut = !!terms && terms.installmentsRemaining > schedule.length;
  return (
    <>
      <Row
        lead={
          <IconTile icon={item.side === "asset" ? AccountsIcon : DebtIcon} />
        }
        title={item.name}
        note={
          <View style={{ gap: 3 }}>
            <Text size="small" tone="muted-foreground">
              {terms
                ? extras("debtLine", {
                    count: terms.installmentsRemaining,
                    date: shortDay(terms.nextDue),
                  })
                : `${t(`item_${item.kind as "property"}`)} · ${t("valuedOn", { date: day(item.valueDate) })}`}
            </Text>
            {terms?.nature === "estimated" && (
              <Badge tone="warning">{extras("nature_estimated")}</Badge>
            )}
          </View>
        }
        value={<Money value={item.value} weight="semibold" />}
        href={`/sheet/investments/net-worth?id=${item.id}`}
        last={last && !terms}
      />
      {terms && (
        <View style={{ paddingHorizontal: spacing[4] }}>
          <TextButton
            title={extras(open ? "itemDetails" : "scheduleLink")}
            onPress={() => setOpen((value) => !value)}
          />
          {open && (
            <View style={{ paddingBottom: spacing[3] }}>
              <ValueLine label={extras("installment")}>
                <Money value={terms.installmentAmount} weight="semibold" />
              </ValueLine>
              <ValueLine label={extras("ratePerYear")}>
                <Text tone={terms.annualRate ? undefined : "muted-foreground"}>
                  {terms.annualRate === null
                    ? extras("rateMissing")
                    : `${decimal(terms.annualRate)}%`}
                </Text>
              </ValueLine>
              <ValueLine
                label={extras("installmentsSum")}
                help={extras("installmentsSumNote")}
              >
                <Money value={installmentsSum(terms)} weight="semibold" />
              </ValueLine>
              {cut && (
                <Text size="small" tone="muted-foreground">
                  {extras("scheduleLimited", {
                    shown: schedule.length,
                    total: terms.installmentsRemaining,
                  })}
                </Text>
              )}
              {schedule.map((row) => (
                <ValueLine key={row.date} label={day(row.date)}>
                  <Money value={row.amount} />
                </ValueLine>
              ))}
            </View>
          )}
        </View>
      )}
    </>
  );
}

import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { CardsIcon, CategoriesIcon, IncomeIcon } from "@/components/icons";
import { useOverviewPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import { daysInMonth } from "@/modules/cards/domain/card";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { starterCount } from "@/modules/transactions/domain/starter-labels";
import {
  BudgetBlock,
  GoalsBlock,
  HistoryBlock,
  MonthBlock,
  NextBlock,
  ReviewStrip,
  SpentBlock,
  WorthBlock,
} from "~/home/blocks";
import {
  trailMarks,
  useTrailAxis,
} from "@/modules/planning/components/trail-marks";
import { FreeHero } from "~/home/free-hero";
import { TrailChart } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { AreaTitle, HeaderActions } from "~/ui/header-actions";
import { IconTile } from "~/ui/icon";
import {
  Anchor,
  Button,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { MonthSwitcher } from "~/ui/month-switcher";
import { Money, Text } from "~/ui/text";

/** Before the first account: one step, and what the page will do with it. */
function FirstSteps() {
  const a = useTranslations("Areas");
  const t = useTranslations("Home");
  const router = useRouter();
  const next = [
    ["income", IncomeIcon, "/app/planning/agenda"],
    ["cards", CardsIcon, "/sheet/cards/new"],
    ["categories", CategoriesIcon, "/app/organization"],
  ] as const;
  return (
    <Screen>
      <Anchor style={{ gap: 14 }}>
        <Text size="title" weight="semibold" accessibilityRole="header">
          {t("emptyTitle")}
        </Text>
        <Text size="field" tone="muted-foreground">
          {t("emptyNote")}
        </Text>
        <Button
          title={a("firstAccount")}
          onPress={() => router.push("/sheet/accounts/new")}
        />
      </Anchor>
      <Panel title={t("afterTitle")}>
        {next.map(([key, icon, href], index) => (
          <Row
            key={key}
            inset={false}
            lead={<IconTile icon={icon} />}
            title={t(`after_${key}`)}
            note={
              <Text size="small" tone="muted-foreground">
                {t(`after_${key}Note`, { count: starterCount })}
              </Text>
            }
            href={href}
            last={index === next.length - 1}
          />
        ))}
      </Panel>
    </Screen>
  );
}

export default function Home() {
  const a = useTranslations("Areas");
  const t = useTranslations("Home");
  const planning = useTranslations("Planning");
  const extras = useTranslations("OverviewExtras");
  const [month, setMonth] = useState<string | null>(null);
  const query = useOverviewPage(month ? `month=${month}` : "");
  const title = (
    <>
      <Stack.Screen options={{ title: a("overview") }} />
      <AreaTitle>{a("overview")}</AreaTitle>
    </>
  );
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
        <Loading blocks={[430, 240, 180]} />
      </>
    );
  const { accounts, data, monthly, balance, home: view } = query.data;
  if (!accounts.length || !data || !balance || !view)
    return (
      <>
        {title}
        <HeaderActions />
        <FirstSteps />
      </>
    );
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        <MonthSwitcher
          month={data.month}
          max={data.today.slice(0, 7)}
          onChange={setMonth}
        />
        {view.free ? (
          <FreeHero
            free={view.free}
            trail={view.trail}
            from={data.period.from}
            income={view.income}
          />
        ) : view.closing ? (
          <Closing view={view} period={data.period} />
        ) : (
          <Anchor style={{ gap: 8 }}>
            <Text tone="muted-foreground">{planning("freeLabel")}</Text>
            <Money value={null} size="total" weight="semibold" />
            <Text tone="muted-foreground">{planning("freeMissing")}</Text>
            <InformBalance title={t("freeMissingAction")} />
          </Anchor>
        )}
        <ReviewStrip review={view.review} />
        {data.unconverted > 0 && (
          <Notice tone="warning">
            {extras("unconverted", { count: data.unconverted })}
          </Notice>
        )}
        <NextBlock items={view.next} today={data.today} />
        <CurrentMonth data={data} view={view} />
        <BudgetBlock
          budget={data.budget}
          limits={view.limits}
          byCategory={data.categoryBudgets}
          month={data.month}
        />
        <SpentBlock
          categories={view.categories}
          payees={view.payees}
          categoryHref={(categoryId) =>
            `/app/transactions?${new URLSearchParams({
              ...data.period,
              kind: "expense",
              status: "posted",
              categoryId: categoryId ?? uncategorizedCategory,
            })}`
          }
        />
        <GoalsBlock goals={data.goals} />
        <WorthBlock
          position={data.position}
          series={data.netWorth}
          known={balance.knownCount > 0}
        />
        <HistoryBlock
          points={monthly.map((point) => {
            const last = `${point.month}-${String(daysInMonth(point.month)).padStart(2, "0")}`;
            return {
              ...point,
              href: `/app/transactions?${new URLSearchParams({
                from: `${point.month}-01`,
                to: last < data.period.to ? last : data.period.to,
              })}`,
            };
          })}
        />
      </Screen>
      <FloatingAdd
        tab
        add={{ label: a("newEntry"), href: "/sheet/transactions/new" }}
      />
    </>
  );
}

type Page = NonNullable<ReturnType<typeof useOverviewPage>["data"]>;
type HomeView = NonNullable<Page["home"]>;
type Data = NonNullable<Page["data"]>;

function InformBalance({ title }: { title: string }) {
  const router = useRouter();
  return (
    <Button
      variant="soft"
      title={title}
      onPress={() => router.push("/accounts" as never)}
    />
  );
}

/** A month that is over: what was in the accounts on its last day. */
function Closing({ view, period }: { view: HomeView; period: Data["period"] }) {
  const t = useTranslations("Home");
  const day = useDayMonth();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  return (
    <Anchor style={{ gap: 12 }}>
      <View>
        <Text tone="muted-foreground">
          {t("closingLabel", { date: day(view.closing!.date) })}
        </Text>
        <Money
          size="total"
          weight="semibold"
          value={view.closing!.value}
          tone="auto"
        />
      </View>
      <TrailChart
        zero
        label={t("closingTrail")}
        points={trailMarks(view.trail, {
          income: view.income && {
            date: view.income.date,
            label:
              view.income.name.length <= 18 ? view.income.name : t("income"),
          },
          detail,
        })}
        axis={axis(period.from, period.to)}
      />
    </Anchor>
  );
}

function CurrentMonth({ data, view }: { data: Data; view: HomeView }) {
  const t = useTranslations("Home");
  const format = useFormatter();
  const locale = useLocale();
  const nameOf = (month: string) =>
    format.dateTime(new Date(`${month}-15T12:00:00Z`), {
      month: "long",
      timeZone: "UTC",
    });
  const name = nameOf(data.month);
  const title = name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  const reference = nameOf(data.reference.from.slice(0, 7));
  return (
    <MonthBlock
      month={view.month}
      title={data.inProgress ? t("monthTitle", { month: title }) : title}
      versus={
        data.inProgress
          ? t("periodDays", {
              from: Number(data.reference.from.slice(8)),
              to: Number(data.reference.to.slice(8)),
              month: reference,
            })
          : t("periodMonth", { month: reference })
      }
      comparison={data.comparison.income}
      period={data.period}
    />
  );
}

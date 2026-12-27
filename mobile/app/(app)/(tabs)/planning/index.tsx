import { Pressable, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePlanningSummary } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import {
  useAheadAxis,
  useAheadMarks,
} from "@/modules/planning/components/ahead-marks";
import { useAgendaItems } from "~/planning/agenda-items";
import { BudgetBar, BudgetLeftText } from "~/planning/budget";
import { GoalTrail, Timeline, TrailChart } from "~/ui/charts";
import { AreaTitle, HeaderActions } from "~/ui/header-actions";
import { Chevron, LabelIcon } from "~/ui/icon";
import {
  Anchor,
  BlockTitle,
  Button,
  LoadError,
  Loading,
  Panel,
  Screen,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text, useMasked } from "~/ui/text";

type Summary = NonNullable<ReturnType<typeof usePlanningSummary>["data"]>;

/** What is free to spend, and the way to the first tab, which explains it. */
function FreeLine({ free }: { free: NonNullable<Summary["free"]> }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const colors = useColors();
  const router = useRouter();
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.navigate("/")}
      style={({ pressed }) => ({
        borderTopWidth: 1,
        borderTopColor: colors.divider,
        paddingTop: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[3],
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text tone="muted-foreground">
          {t("freeUntil", {
            date: format.dateTime(new Date(`${free.until}T12:00:00Z`), {
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            }),
          })}
        </Text>
        <Money size="title" weight="semibold" value={free.amount} tone="auto" />
        {free.perDay === null ? (
          <Text tone="danger">{t("freeNegative")}</Text>
        ) : (
          <Text>
            {p.rich("perDay", {
              amount: () => <Money key="amount" inline value={free.perDay} />,
            })}
          </Text>
        )}
      </View>
      <Chevron />
    </Pressable>
  );
}

function Ahead({ free, trail }: Pick<Summary, "free" | "trail">) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const router = useRouter();
  const day = useDayMonth();
  const axis = useAheadAxis();
  const marks = useAheadMarks();
  if (!free || !trail)
    return (
      <Anchor style={{ gap: spacing[2] }}>
        <Text tone="muted-foreground">{t("freeLabel")}</Text>
        <Money value={null} size="total" weight="semibold" />
        <Text tone="muted-foreground">{t("freeMissing")}</Text>
        <Button
          variant="soft"
          title={t("openAccounts")}
          onPress={() => router.push("/accounts" as never)}
        />
      </Anchor>
    );
  return (
    <Anchor style={{ gap: spacing[3] }}>
      <BlockTitle
        title={p("aheadTitle")}
        note={p("aheadNote")}
        href="/app/planning/projection"
        action={t("nav_projection")}
      />
      <TrailChart
        height={190}
        label={p("aheadLabel", { date: day(trail.until) })}
        points={marks(trail.steps)}
        axis={axis(trail.steps[0]!.date, trail.until)}
      />
      <FreeLine free={free} />
    </Anchor>
  );
}

export default function Planning() {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const masked = useMasked();
  const query = usePlanningSummary();
  const line = useAgendaItems(query.data?.today ?? "");
  const title = (
    <>
      <Stack.Screen options={{ title: t("title") }} />
      <AreaTitle>{t("title")}</AreaTitle>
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
        <Loading blocks={[360, 300, 200]} />
      </>
    );
  const { limits, agenda, goals, free, trail, icons } = query.data;
  const block = (name: string, href: string) => ({
    title: name,
    href,
    action: t("open"),
    label: `${t("open")}: ${name}`,
  });
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        <Ahead free={free} trail={trail} />
        <Panel {...block(t("nav_agenda"), "/app/planning/agenda")}>
          {agenda.length ? (
            <Timeline items={agenda.map((item) => line(item, false))} />
          ) : (
            <Text tone="muted-foreground">{t("agendaEmptyNote")}</Text>
          )}
        </Panel>
        <Panel {...block(p("limitsTitle"), "/app/planning/budgets")}>
          {limits.length ? (
            <View style={{ gap: 14 }}>
              {limits.map((item) => (
                <View key={item.id} style={{ gap: 6 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing[2],
                    }}
                  >
                    <LabelIcon
                      icon={
                        icons.find(({ id }) => id === item.categoryId)?.icon ??
                        "tag"
                      }
                    />
                    <Text numberOfLines={1} style={{ flex: 1 }}>
                      {item.name}
                    </Text>
                    <BudgetLeftText result={item} />
                  </View>
                  <BudgetBar {...item} size="sm" />
                </View>
              ))}
            </View>
          ) : (
            <Text tone="muted-foreground">{t("noBudgetsNote")}</Text>
          )}
        </Panel>
        <Panel {...block(t("nav_goals"), "/app/planning/goals")}>
          {goals.length ? (
            <View style={{ gap: spacing[3] }}>
              {goals.map((goal) => (
                <View key={goal.id} style={{ gap: 4 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <Text numberOfLines={1} style={{ flex: 1 }}>
                      {goal.name}
                    </Text>
                    {goal.percent !== null && (
                      <Text tone="muted-foreground">
                        {masked(`${goal.percent}%`)}
                      </Text>
                    )}
                  </View>
                  <GoalTrail
                    percent={goal.percent ?? 0}
                    label={t("goalProgress", { name: goal.name })}
                  />
                </View>
              ))}
            </View>
          ) : (
            <Text tone="muted-foreground">{t("noGoalsNote")}</Text>
          )}
        </Panel>
      </Screen>
    </>
  );
}

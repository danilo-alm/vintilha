import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { IncomeIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import type { usePlanningPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { useWrite } from "~/data/use-write";
import { Icon, LabelIcon } from "~/ui/icon";
import { Notice, Panel, Row } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";
import { SmallButton } from "./parts";

export type Agenda = NonNullable<
  ReturnType<typeof usePlanningPage<"agenda">>["data"]
>;

/** Dismisses a suggestion or a hypothesis; one write at a time, with its error in sight. */
function useDismiss() {
  const { pending, error, send } = useWrite();
  const [active, setActive] = useState("");
  return {
    error,
    pendingOf: (key: string) => pending && active === key,
    dismiss(key: string, signature: string) {
      setActive(key);
      void send("/api/planning/suggestions", "POST", { key, signature });
    },
  };
}

function Failure({ error }: { error: ReturnType<typeof useWrite>["error"] }) {
  const flow = useTranslations("LedgerFlow");
  return error && <Notice tone="danger">{flow(error)}</Notice>;
}

function useItemStyle() {
  const colors = useColors();
  return (last: boolean) => [
    styles.item,
    !last && {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
  ];
}

/** What changed in what already happened, as hypotheses: the decision stays with the person. */
export function Insights({ data }: { data: Agenda }) {
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const itemStyle = useItemStyle();
  const { error, pendingOf, dismiss } = useDismiss();
  const nameOf = (id: string) =>
    data.recurrences.find(({ recurrence }) => recurrence.id === id)?.recurrence
      .name;
  const signals = data.insights.signals.filter((one) =>
    nameOf(one.recurrenceId),
  );
  const similar = data.insights.similar.filter((pair) =>
    pair.recurrenceIds.every(nameOf),
  );
  const count = signals.length + similar.length;
  if (!count) return null;
  return (
    <Panel title={x("insightsTitle")} note={x("insightsNote")}>
      <Failure error={error} />
      {signals.map((signal, index) => (
        <View key={signal.key} style={itemStyle(index === count - 1)}>
          <Text weight="medium">
            {x(`insight_${signal.type}`, {
              name: nameOf(signal.recurrenceId)!,
            })}
          </Text>
          <Text size="small" tone="muted-foreground">
            {signal.type === "price" ? (
              <>
                {x("insightExpected")} <Money inline value={signal.expected} />
                {"  "}
                {x("insightObserved")}{" "}
                <Money inline tone="foreground" value={signal.observed} />
              </>
            ) : (
              x("insightFrequencyDetail", {
                observed: signal.observed,
                expected: signal.expected,
              })
            )}
          </Text>
          <View style={styles.actions}>
            <SmallButton
              title={x("insightReview")}
              onPress={() =>
                router.push({
                  pathname: `/sheet/planning/recurrences/${signal.recurrenceId}/edit`,
                  params: {
                    mode: "future",
                    ...(signal.type === "price" && { amount: signal.observed }),
                  },
                } as never)
              }
            />
            <SmallButton
              variant="ghost"
              title={x("insightDismiss")}
              pending={pendingOf(signal.key)}
              // Only the key filters it; the signature never carries a value.
              onPress={() => dismiss(signal.key, signal.type)}
            />
          </View>
        </View>
      ))}
      {similar.map((pair, index) => (
        <View
          key={pair.key}
          style={itemStyle(signals.length + index === count - 1)}
        >
          <Text weight="medium">
            {x("insightSimilar", {
              a: nameOf(pair.recurrenceIds[0])!,
              b: nameOf(pair.recurrenceIds[1])!,
            })}
          </Text>
          <Text size="small" tone="muted-foreground">
            {x(`insightSimilar_${pair.reason}`)}
          </Text>
          <View style={styles.actions}>
            <SmallButton
              variant="ghost"
              title={x("insightDismiss")}
              pending={pendingOf(pair.key)}
              onPress={() => dismiss(pair.key, pair.reason)}
            />
          </View>
        </View>
      ))}
    </Panel>
  );
}

/** What the history shows that repeats and is not on the agenda yet. */
export function Suggestions({ data }: { data: Agenda }) {
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const itemStyle = useItemStyle();
  const { error, pendingOf, dismiss } = useDismiss();
  const { suggestions } = data;
  if (!suggestions.length) return null;
  return (
    <Panel title={p("suggestions")}>
      <Failure error={error} />
      {suggestions.map((one, index) => (
        <View key={one.key} style={itemStyle(index === suggestions.length - 1)}>
          <View style={styles.pair}>
            <View style={{ flex: 1 }}>
              <Text weight="medium">{one.name}</Text>
              <Text size="small" tone="muted-foreground">
                {p("suggestionDetail", {
                  count: one.count,
                  day: one.dayOfMonth,
                })}
              </Text>
            </View>
            <Money
              weight="semibold"
              value={one.amount}
              currency={
                data.accounts.find(({ id }) => id === one.accountId)
                  ?.currency ?? "BRL"
              }
              style={{ flexShrink: 0 }}
            />
          </View>
          <View style={styles.actions}>
            <SmallButton
              title={p("suggestionCreate")}
              onPress={() =>
                router.push({
                  pathname: "/sheet/planning/recurrences/new",
                  params: { suggestion: one.key },
                } as never)
              }
            />
            <SmallButton
              variant="ghost"
              title={x("insightDismiss")}
              pending={pendingOf(one.key)}
              onPress={() => dismiss(one.key, one.signature)}
            />
          </View>
        </View>
      ))}
    </Panel>
  );
}

/** The bills and the income that repeat, each one opening what can be changed in it. */
export function SeriesList({ data }: { data: Agenda }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const day = useDayMonth();
  const colors = useColors();
  const { monthly, others, bills } = data.series;
  const some = monthly.length + others.length > 0;
  const row = (
    { recurrence: one, next }: (typeof monthly)[number],
    usual: boolean,
    last: boolean,
  ) => {
    const facts = usual
      ? p("everyMonthOn", { day: Number(one.startDate.slice(8)) })
      : [
          t("every", { interval: one.interval, unit: one.unit }),
          next && t("nextOn", { date: day(next.date) }),
        ]
          .filter(Boolean)
          .join(", ");
    return (
      <Row
        key={one.id}
        inset={false}
        last={last}
        href={`/sheet/planning/recurrences/${one.id}/edit`}
        lead={
          one.kind === "income" ? (
            <Icon as={IncomeIcon} tone="muted-foreground" />
          ) : (
            <LabelIcon
              size={20}
              icon={
                data.categories.find(({ id }) => id === one.categoryId)?.icon ??
                "uncategorized"
              }
            />
          )
        }
        title={one.name}
        note={[
          facts,
          one.amountType === "estimated" && p("estimatedLower"),
          !one.active && t("pausedSeries"),
        ]
          .filter(Boolean)
          .join(", ")}
        value={
          <Money
            weight="semibold"
            value={one.amount}
            tone={one.kind === "income" ? "success" : undefined}
          />
        }
      />
    );
  };
  return (
    <Panel
      title={p("everyMonth")}
      note={some ? p("everyMonthNote") : undefined}
    >
      {!some && <Text tone="muted-foreground">{t("noRecurrences")}</Text>}
      {monthly.map((item, index) =>
        row(item, true, index === monthly.length - 1),
      )}
      {bills && (
        <View
          style={[
            styles.pair,
            styles.total,
            { borderTopColor: colors.foreground },
          ]}
        >
          <Text weight="semibold" style={{ flex: 1 }}>
            {p("fixedBills")}
          </Text>
          <Money size="heading" weight="semibold" value={bills} />
        </View>
      )}
      {others.length > 0 && monthly.length > 0 && (
        <Text
          weight="semibold"
          accessibilityRole="header"
          style={{ marginTop: spacing[4] }}
        >
          {p("otherSeries")}
        </Text>
      )}
      {others.map((item, index) =>
        row(item, false, index === others.length - 1),
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 12, gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  pair: { flexDirection: "row", alignItems: "center", gap: 12 },
  total: { borderTopWidth: 2, paddingTop: 10 },
});

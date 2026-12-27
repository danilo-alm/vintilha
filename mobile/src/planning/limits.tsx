import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { usePlanningPage } from "@/lib/entity-selectors";
import type { BudgetMonth } from "@/modules/planning/domain/budget";
import { monthRange } from "@/modules/reports/read-models/closings";
import { appPath } from "~/navigation";
import { Help } from "~/ui/help";
import { LabelIcon } from "~/ui/icon";
import { Anchor, Badge, EmptyState, Panel } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";
import { BudgetBar, BudgetLeft, BudgetLeftText, BudgetParts } from "./budget";
import { Archived, Expandable, Facts, isZero, SmallButton } from "./parts";

type LimitsView = NonNullable<
  ReturnType<typeof usePlanningPage<"budgets">>["data"]
>;
type Item = LimitsView["items"][number];

export function Limits({ view }: { view: LimitsView }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const router = useRouter();
  const overall = view.items.find(({ budget }) => budget.categoryId === null);
  // The overall budget is already the block above; the list holds the others.
  const listed = view.items.filter((item) => item !== overall);
  const rest = view.withoutLimit;
  const create = (category?: string) =>
    router.push({
      pathname: "/sheet/planning/budgets/new",
      params: category ? { category } : {},
    } as never);
  return (
    <>
      {view.items.length === 0 ? (
        <EmptyState
          title={t("noBudgets")}
          note={t("noBudgetsNote")}
          action={{ title: t("newBudget"), onPress: () => create() }}
        />
      ) : (
        <Anchor>
          {overall ? (
            <Overall item={overall} view={view} />
          ) : (
            <State alerts={view.alerts} />
          )}
        </Anchor>
      )}
      {(listed.length > 0 || rest) && (
        <Panel title={x("byCategory")} note={p("cardAndAccount")}>
          {listed.map((item, index) => (
            <Limit
              key={item.budget.id}
              item={item}
              view={view}
              last={!rest && index === listed.length - 1}
            />
          ))}
          {rest && (
            <View style={{ paddingTop: 14, gap: spacing[2] }}>
              <View style={styles.pair}>
                <Text tone="muted-foreground" style={{ flex: 1 }}>
                  {p("withoutLimit", {
                    names: rest.categories
                      .slice(0, 3)
                      .map(({ name }) => name)
                      .join(", "),
                    count: Math.max(rest.categories.length - 3, 0),
                  })}
                </Text>
                <Money weight="semibold" value={rest.total} />
              </View>
              <View style={{ flexDirection: "row" }}>
                <SmallButton
                  title={p("setLimit")}
                  onPress={() => create(rest.categories[0]!.id)}
                />
              </View>
            </View>
          )}
        </Panel>
      )}
      <Archived
        title={t("archivedBudgets")}
        items={view.archived.map(({ id, name, version }) => ({
          id,
          name,
          label: t("restore"),
          url: `/api/planning/budgets/${id}`,
          body: { action: "archive", version, archived: false },
        }))}
      />
    </>
  );
}

/** What still fits in the month, over everything that is spent. */
function Overall({ item, view }: { item: Item; view: LimitsView }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const colors = useColors();
  const { result, shares, budget } = item;
  return (
    <View style={{ gap: spacing[2] }}>
      <View style={styles.pair}>
        <Text tone="muted-foreground">
          {p(result.exceeded === null ? "stillFits" : "pastTotal")}
        </Text>
        <Help label={t("overallName")}>{t("budgetNote")}</Help>
      </View>
      <BudgetLeft result={result} />
      <View style={{ marginTop: spacing[2] }}>
        <BudgetBar
          size="xl"
          name={budget.name}
          {...result}
          shares={shares}
          marker={view.place?.share}
        />
      </View>
      <BudgetParts result={result} />
      {view.place && result.state !== "over" && (
        <View style={[styles.pair, { gap: 8 }]}>
          <View
            style={{ width: 2, height: 14, backgroundColor: colors.foreground }}
          />
          <Text size="small" tone="muted-foreground">
            {p("dayOfMonth", view.place)}
          </Text>
        </View>
      )}
      <Expandable last content={() => <Details item={item} view={view} />}>
        <Text weight="semibold" tone="primary">
          {t("details")}
        </Text>
      </Expandable>
    </View>
  );
}

/**
 * Without an overall limit there is no total: the sum of the categories would be another number, so
 * the answer is the state of the limits.
 */
function State({ alerts }: { alerts: LimitsView["alerts"] }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const attention = [
    alerts.over > 0 && x("budgetAlertOver", { count: alerts.over }),
    alerts.alert > 0 && x("budgetAlertAttention", { count: alerts.alert }),
  ].filter((text) => typeof text === "string");
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.pair}>
        <Text tone="muted-foreground">{t("budgetsState")}</Text>
        <Help label={t("budgetsState")}>{t("budgetNote")}</Help>
      </View>
      <Text size="title" weight="semibold">
        {attention[0] ?? x("budgetsFine")}
      </Text>
      {attention[1] && <Text tone="muted-foreground">{attention[1]}</Text>}
    </View>
  );
}

function StateBadge({ state }: { state: BudgetMonth["state"] }) {
  const t = useTranslations("Plans");
  return state === "over" ? (
    <Badge tone="danger">{t("over")}</Badge>
  ) : state === "alert" ? (
    <Badge tone="warning">{t("near")}</Badge>
  ) : null;
}

/** One category against its limit: a line that opens what is behind it. */
function Limit({
  item,
  view,
  last,
}: {
  item: Item;
  view: LimitsView;
  last: boolean;
}) {
  const p = useTranslations("Plans");
  const { budget, result, shares } = item;
  const { realized, committed } = result;
  const spent = !isZero(realized) || isZero(committed);
  return (
    <Expandable last={last} content={() => <Details item={item} view={view} />}>
      <View style={styles.pair}>
        <LabelIcon
          size={20}
          icon={
            view.categories.find(({ id }) => id === budget.categoryId)?.icon ??
            "tag"
          }
        />
        <Text
          weight="medium"
          numberOfLines={1}
          style={{ flex: 1, minWidth: 0 }}
        >
          {budget.name}
        </Text>
        <StateBadge state={result.state} />
      </View>
      <BudgetBar name={budget.name} {...result} shares={shares} size="lg" />
      <View style={styles.wrap}>
        <Text size="small" tone="muted-foreground">
          {p.rich(
            !spent
              ? "expected"
              : isZero(committed)
                ? "spent"
                : "spentAndExpected",
            {
              amount: () => (
                <Money key="a" inline value={spent ? realized : committed} />
              ),
              expected: () => <Money key="e" inline value={committed} />,
            },
          )}
        </Text>
        <BudgetLeftText result={result} />
      </View>
    </Expandable>
  );
}

function Details({ item, view }: { item: Item; view: LimitsView }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const router = useRouter();
  const { budget, result } = item;
  return (
    <>
      <Facts
        items={[
          {
            key: "cap",
            label: t("limit"),
            value: <Money weight="medium" value={result.cap} />,
          },
          {
            key: "projected",
            label: t("projected"),
            value: <Money weight="medium" value={result.projected} />,
          },
          ...(budget.carryOver === "carry"
            ? [
                {
                  key: "in",
                  label: t("carryIn"),
                  value: (
                    <Money weight="medium" tone="auto" value={result.carryIn} />
                  ),
                },
              ]
            : []),
          {
            key: "over",
            label: t("carryOver"),
            value: t(budget.carryOver === "carry" ? "carryYes" : "carryNo"),
          },
          {
            key: "base",
            label: t("cardBase"),
            value: t(
              budget.cardBase === "consumption"
                ? "baseConsumption"
                : "baseCommitments",
            ),
          },
        ]}
      />
      <View style={styles.actions}>
        <SmallButton
          title={t("edit")}
          onPress={() =>
            router.push({
              pathname: `/sheet/planning/budgets/${budget.id}/edit`,
              params: { month: view.month },
            } as never)
          }
        />
        <SmallButton
          variant="ghost"
          title={p("seeSpending")}
          onPress={() =>
            router.push(
              appPath(
                `/app/transactions?${new URLSearchParams({
                  ...monthRange(view.month),
                  kind: "expense",
                  ...(budget.categoryId && { categoryId: budget.categoryId }),
                })}`,
              ),
            )
          }
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: 12,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

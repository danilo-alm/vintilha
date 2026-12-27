import { StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { AgendaIcon, GoalIcon, SavingsIcon } from "@/components/icons";
import { usePlanningPage } from "@/lib/entity-selectors";
import type { GoalsData } from "~/planning/goal-fields";
import {
  accountOption,
  Archived,
  Expandable,
  Facts,
  isZero,
  SmallButton,
} from "~/planning/parts";
import { GoalTrail, ShareBar } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { Icon, LabelIcon } from "~/ui/icon";
import {
  Anchor,
  Badge,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text, useMasked } from "~/ui/text";

const icons = {
  goal: GoalIcon,
  provision: AgendaIcon,
  emergency: SavingsIcon,
} as const;

export default function Goals() {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const router = useRouter();
  const query = usePlanningPage("goals", "");
  const title = <Stack.Screen options={{ title: t("nav_goals") }} />;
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
        <Loading blocks={[150, 420]} />
      </>
    );
  const { data } = query;
  const { view } = data;
  const create = "/sheet/planning/goals/new";
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        {view.items.length === 0 ? (
          <EmptyState
            title={t("noGoals")}
            note={t("noGoalsNote")}
            action={{
              title: t("newGoal"),
              onPress: () => router.push(create as never),
            }}
          />
        ) : (
          <>
            <Anchor>
              <View style={styles.pair}>
                <Text tone="muted-foreground">{p("savedForGoals")}</Text>
                <Help label={p("savedForGoals")}>
                  {`${t("reserveStaysInBalance")} ${t("allocationsNote")}`}
                </Help>
              </View>
              <Money
                size="total"
                weight="semibold"
                value={view.totalReserved}
              />
              {view.perMonth && (
                <View style={styles.wrap}>
                  <Text tone="muted-foreground">{p("toReachDates")}</Text>
                  <Text>
                    {p.rich("amountPerMonth", {
                      amount: () => (
                        <Money
                          key="amount"
                          inline
                          weight="semibold"
                          value={view.perMonth}
                        />
                      ),
                    })}
                  </Text>
                </View>
              )}
            </Anchor>
            <Panel title={p("goalsOrder")}>
              {view.items.map((item, index) => (
                <Goal
                  key={item.goal.id}
                  item={item}
                  data={data}
                  last={index === view.items.length - 1}
                />
              ))}
            </Panel>
            <Allocations data={data} />
          </>
        )}
        <Archived
          title={t("archivedGoals")}
          items={view.archived.map(({ id, name, version }) => ({
            id,
            name,
            label: t("reopen"),
            url: `/api/planning/goals/${id}`,
            body: { action: "setStatus", version, status: "active" },
          }))}
        />
      </Screen>
      <FloatingAdd add={{ label: t("newGoal"), href: create }} />
    </>
  );
}

function Goal({
  item: { goal, progress },
  data,
  last,
}: {
  item: GoalsData["view"]["items"][number];
  data: GoalsData;
  last: boolean;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const masked = useMasked();
  const router = useRouter();
  const active = goal.status === "active";
  const category = data.categories.find(({ id }) => id === goal.categoryId);
  const account = data.accounts.find(({ id }) => id === goal.accountId);
  const free =
    data.view.allocations.find((one) => one.accountId === goal.accountId)
      ?.free ?? null;
  const open = (step: string) =>
    router.push(`/sheet/planning/goals/${goal.id}/${step}` as never);
  return (
    <Expandable
      last={last}
      content={() => (
        <>
          <Facts
            items={[
              {
                key: "remaining",
                label: t("remaining"),
                value: (
                  <Money
                    weight="medium"
                    tone="auto"
                    value={progress.remaining}
                  />
                ),
              },
              {
                key: "priority",
                label: t("priority"),
                value: t(`priority_${goal.priority}`),
              },
              ...(progress.delayed
                ? [
                    {
                      key: "delayed",
                      label: t("ifDelayed", {
                        months: progress.delayed.months,
                      }),
                      value: (
                        <Money
                          weight="medium"
                          value={progress.delayed.monthlyNeeded}
                        />
                      ),
                    },
                  ]
                : []),
              ...(progress.anticipated
                ? [
                    {
                      key: "anticipated",
                      label: t("ifAnticipated", {
                        months: progress.anticipated.months,
                      }),
                      value: (
                        <Money
                          weight="medium"
                          value={progress.anticipated.monthlyNeeded}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {progress.emergency && (
            <Text size="small" tone="muted-foreground">
              {t(`emergencyBase_${progress.emergency.source}`, {
                months: goal.emergencyMonths ?? 0,
              })}{" "}
              <Money inline value={progress.emergency.monthlyBase} />
            </Text>
          )}
          {active &&
            account &&
            !isZero(progress.remaining) &&
            !isZero(free) && (
              <Text size="small" tone="muted-foreground">
                {p.rich("couldSeparate", {
                  account: account.nickname,
                  amount: () => <Money key="amount" inline value={free} />,
                })}
              </Text>
            )}
          <View style={styles.actions}>
            {active && (
              <SmallButton
                title={t("contributeShort")}
                onPress={() => open("move")}
              />
            )}
            <SmallButton
              variant={active ? "ghost" : "soft"}
              title={t("edit")}
              onPress={() => open("edit")}
            />
          </View>
        </>
      )}
    >
      <View style={[styles.pair, { gap: 12 }]}>
        {category ? (
          <LabelIcon icon={category.icon} size={22} />
        ) : (
          <Icon as={icons[goal.kind]} size={22} />
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="semibold" numberOfLines={2}>
            {goal.name}
          </Text>
          <Text size="small" tone="muted-foreground">
            {goal.deadline
              ? p("untilDate", {
                  date: format.dateTime(
                    new Date(`${goal.deadline}T12:00:00Z`),
                    {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    },
                  ),
                })
              : p("noDate")}
          </Text>
        </View>
        {!active && (
          <Badge tone="success">{t(`goalStatus_${goal.status}`)}</Badge>
        )}
      </View>
      <GoalTrail
        percent={progress.percent ?? 0}
        label={t("goalProgress", { name: goal.name })}
      />
      <View style={styles.wrap}>
        <Text size="small" tone="muted-foreground">
          <Money
            inline
            weight="semibold"
            tone="foreground"
            value={progress.reserved}
          />
          {progress.target !== null && (
            <>
              {" "}
              {x("of")} <Money inline value={progress.target} />
            </>
          )}
        </Text>
        <Text size="small" tone="muted-foreground">
          {progress.emergency
            ? masked(
                p("covers", {
                  months: Number(progress.emergency.monthsCovered),
                }),
              )
            : active &&
              !isZero(progress.monthlyNeeded) &&
              p.rich("perMonth", {
                amount: () => (
                  <Money key="amount" inline value={progress.monthlyNeeded} />
                ),
              })}
        </Text>
      </View>
      {goal.kind === "emergency" && progress.target === null && (
        <Notice tone="warning">{t("emergencyNoBase")}</Notice>
      )}
      {progress.overdue && <Notice tone="danger">{t("overdue")}</Notice>}
    </Expandable>
  );
}

/** Where the money of the goals is, against what each account has. */
function Allocations({ data: { view, accounts } }: { data: GoalsData }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  if (!view.allocations.length) return null;
  return (
    <Panel title={p("whereMoney")} note={p("whereNote")}>
      {view.allocations.map((one, index) => {
        const account = accounts.find(({ id }) => id === one.accountId);
        return (
          <Row
            key={one.accountId}
            inset={false}
            last={index === view.allocations.length - 1}
            href={`/app/accounts/${one.accountId}`}
            lead={account && accountOption(account).mark}
            title={account?.nickname ?? ""}
            note={
              <View style={{ gap: 6, marginTop: 4 }}>
                <ShareBar
                  size="sm"
                  parts={[
                    {
                      key: "reserved",
                      share: one.balance === null ? 0 : one.share,
                      tone: one.status === "over" ? "danger" : "today",
                    },
                  ]}
                />
                <Text size="small" tone="muted-foreground">
                  <Money inline value={one.reserved} />
                  {one.balance !== null && (
                    <>
                      {" "}
                      {x("of")} <Money inline value={one.balance} />
                    </>
                  )}
                </Text>
                {one.status !== "ok" && (
                  <Text
                    size="small"
                    tone={one.status === "over" ? "danger" : "warning"}
                  >
                    {t(`allocation_${one.status}`)}
                  </Text>
                )}
              </View>
            }
          />
        );
      })}
    </Panel>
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

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link, useRouter } from "expo-router";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { ReviewIcon } from "@/components/icons";
import { radii, spacing } from "@/design/tokens";
import type { useOverviewPage } from "@/lib/entity-selectors";
import { formatMoney } from "@/lib/format-money";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import { Segmented } from "~/forms/fields";
import { appPath } from "~/navigation";
import {
  BudgetBar,
  BudgetLeft,
  BudgetLeftText,
  BudgetParts,
} from "~/planning/budget";
import {
  ColumnsChart,
  GoalTrail,
  Legend,
  ShareBar,
  Timeline,
  TrailChart,
} from "~/ui/charts";
import {
  Chevron,
  Icon,
  InstitutionMark,
  LabelIcon,
  type LabelIconName,
} from "~/ui/icon";
import { Badge, Panel } from "~/ui/layout";
import { useColors, usePreferences } from "~/ui/preferences";
import { Money, Strong, Text, useMasked } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useOverviewPage>["data"]>;
type Home = NonNullable<Page["home"]>;
type Month = NonNullable<Page["data"]>;
const zero = /^-?0+(\.0+)?$/;

/** What asks for a look, in one line; it only exists when there is something. */
export function ReviewStrip({ review }: { review: Home["review"] }) {
  const t = useTranslations("Home");
  const colors = useColors();
  const router = useRouter();
  if (!review.total) return null;
  const { difference } = review;
  const bank = findInstitution(difference?.institutionId ?? null);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(appPath("/app/review"))}
      style={({ pressed }) => [
        styles.strip,
        {
          backgroundColor: colors["warning-soft"],
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Icon as={ReviewIcon} size={24} tone="warning" />
      <View style={{ flex: 1 }}>
        <Text weight="semibold">
          {t("reviewCount", { count: review.total })}
        </Text>
        <Text size="small">
          {difference
            ? t.rich(difference.below ? "balanceBelow" : "balanceAbove", {
                name: bank ? everydayName(bank) : difference.name,
                gender: bank ? (bank.feminine ? "f" : "m") : "other",
                amount: () => (
                  <Money key="amount" inline value={difference.amount} />
                ),
              })
            : t("reviewNote")}
        </Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

export function NextBlock({
  items,
  today,
}: {
  items: Home["next"];
  today: string;
}) {
  const t = useTranslations("Home");
  const extras = useTranslations("OverviewExtras");
  const cards = useTranslations("Cards");
  const invoice = useInvoiceTitle();
  const format = useFormatter();
  return (
    <Panel
      title={t("nextTitle")}
      href="/app/planning/agenda"
      action={t("agenda")}
      label={extras("agendaOpen")}
    >
      {items.length === 0 ? (
        <Text tone="muted-foreground">{t("nextEmpty")}</Text>
      ) : (
        <Timeline
          items={items.map((item, index) => {
            const isInvoice = item.type === "invoice-due";
            const isGoal = item.type === "goal-deadline";
            const late = item.status === "overdue";
            const note = isInvoice
              ? item.status === "open"
                ? t("stillOpen", { name: item.name })
                : item.name
              : isGoal
                ? t("goalDeadline")
                : item.date !== item.planned
                  ? t("movedFrom", {
                      day: Number(item.planned.slice(8)),
                      weekday: format.dateTime(
                        new Date(`${item.planned}T12:00:00Z`),
                        { weekday: "long", timeZone: "UTC" },
                      ),
                    })
                  : (item.account ?? undefined);
            return {
              key: `${item.type}-${item.refId}-${item.date}-${index}`,
              date: item.date,
              state: late ? ("late" as const) : ("plan" as const),
              href: isInvoice
                ? `/app/cards/${item.refId}`
                : isGoal
                  ? "/app/planning/goals"
                  : "/app/planning/agenda",
              lead: isInvoice && item.institutionId && (
                <InstitutionMark institutionId={item.institutionId} size={20} />
              ),
              title: isInvoice ? invoice(item.institutionId) : item.name,
              note: (
                <View style={styles.note}>
                  {late && (
                    <Badge tone="danger">{cards("status_overdue")}</Badge>
                  )}
                  {!late && item.date === today && (
                    <Badge tone="warning">{extras("dueToday")}</Badge>
                  )}
                  {note && (
                    <Text
                      size="small"
                      tone="muted-foreground"
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {note}
                    </Text>
                  )}
                </View>
              ),
              value: item.amount !== null && !isGoal && (
                <Money
                  weight="semibold"
                  value={item.amount}
                  sign={
                    item.kind === "income"
                      ? "plus"
                      : item.kind === "expense"
                        ? "minus"
                        : undefined
                  }
                  tone={item.kind === "income" ? "success" : undefined}
                />
              ),
            };
          })}
        />
      )}
    </Panel>
  );
}

export function BudgetBlock({
  budget,
  limits,
  byCategory,
  month,
}: {
  budget: Month["budget"];
  limits: Home["limits"];
  byCategory: Month["categoryBudgets"];
  month: string;
}) {
  const t = useTranslations("OverviewExtras");
  const home = useTranslations("Home");
  const colors = useColors();
  const some = !!budget || byCategory.length > 0;
  return (
    <Panel
      title={home("budgetTitle")}
      href={`/app/planning/budgets?month=${month}`}
      action={some ? t("open") : t("budgetFirst")}
      label={some ? t("budgetOpen") : undefined}
    >
      {budget ? (
        <View style={{ gap: 10 }}>
          <BudgetLeft result={budget} />
          <BudgetBar size="lg" name={t("budgetOverall")} {...budget} />
          <BudgetParts result={budget} />
          {limits.length > 0 && (
            <View style={[styles.under, { borderTopColor: colors.divider }]}>
              {limits.map((item) => (
                <View key={item.id} style={styles.limit}>
                  <Badge tone={item.state === "over" ? "danger" : "warning"}>
                    {home(item.state === "over" ? "over" : "near")}
                  </Badge>
                  <Text numberOfLines={1} style={{ flex: 1 }}>
                    {item.name}
                  </Text>
                  <BudgetLeftText result={item} />
                </View>
              ))}
            </View>
          )}
        </View>
      ) : some ? (
        <View style={{ gap: 14 }}>
          {byCategory.map((item) => (
            <View key={item.id} style={{ gap: 6 }}>
              <View style={styles.pair}>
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
        <Text tone="muted-foreground">{t("budgetEmpty")}</Text>
      )}
    </Panel>
  );
}

/** The difference to the period of comparison, in words; private mode does not say which way. */
function Compared({ amount, versus }: { amount: string; versus: string }) {
  const t = useTranslations("Home");
  const { hidden } = usePreferences();
  return (
    <Text size="small" tone="muted-foreground">
      {zero.test(amount) && !hidden
        ? t("sameAs", { period: versus })
        : t.rich(
            hidden
              ? "differsFrom"
              : amount.startsWith("-")
                ? "lessThan"
                : "moreThan",
            {
              period: versus,
              amount: () => (
                <Money key="amount" inline value={amount.replace("-", "")} />
              ),
            },
          )}
    </Text>
  );
}

/** What came in, what was spent and what is left, with the cards on the day of purchase. */
export function MonthBlock({
  month,
  title,
  versus,
  comparison,
  period,
}: {
  month: Home["month"];
  title: string;
  versus: string;
  comparison: { amount: string } | null;
  period: { from: string; to: string };
}) {
  const t = useTranslations("Home");
  const colors = useColors();
  const records = (kind: string) =>
    appPath(`/app/transactions?${new URLSearchParams({ ...period, kind })}`);
  const amounts = (key: "inAccounts" | "onCards", value: string) =>
    t.rich(key, { amount: () => <Money key="amount" inline value={value} /> });
  return (
    <Panel title={title} note={t("purchaseDay")}>
      <View style={{ gap: 14, marginTop: 6 }}>
        <View style={{ gap: 6 }}>
          <View style={styles.pair}>
            <Link href={records("income")}>
              <Text>{t("cameIn")}</Text>
            </Link>
            <Money size="figure" weight="semibold" value={month.income} />
          </View>
          <ShareBar
            parts={[
              {
                key: "income",
                share: month.shares.income,
                tone: "chart-income",
              },
            ]}
          />
          {comparison && (
            <Compared amount={comparison.amount} versus={versus} />
          )}
        </View>
        <View style={{ gap: 6 }}>
          <View style={styles.pair}>
            <Link href={records("expense")}>
              <Text>{t("spent")}</Text>
            </Link>
            <Money size="figure" weight="semibold" value={month.spent} />
          </View>
          <ShareBar
            parts={[
              {
                key: "accounts",
                share: month.shares.accounts,
                tone: "chart-expense",
              },
              {
                key: "cards",
                share: month.shares.cards,
                tone: "chart-expense",
                planned: true,
              },
            ]}
          />
          <Legend
            items={[
              {
                tone: "chart-expense",
                label: amounts("inAccounts", month.accounts),
              },
              ...(zero.test(month.cards)
                ? []
                : [
                    {
                      tone: "chart-expense" as const,
                      planned: true,
                      label: amounts("onCards", month.cards),
                    },
                  ]),
            ]}
          />
          {month.spentChange && (
            <Compared amount={month.spentChange.amount} versus={versus} />
          )}
        </View>
        <View style={[styles.left, { borderTopColor: colors.foreground }]}>
          <View style={styles.pair}>
            <Text weight="semibold">{t("leftOver")}</Text>
            <Money
              size="figure"
              weight="semibold"
              value={month.left}
              tone="auto"
            />
          </View>
          <View style={styles.pair}>
            <Text size="small" tone="muted-foreground">
              {t("accountsOnly")}
            </Text>
            <Money size="small" value={month.result} tone="muted-foreground" />
          </View>
        </View>
      </View>
    </Panel>
  );
}

/** Where the money went, by category or by who received it, on one scale. */
export function SpentBlock({
  categories,
  payees,
  categoryHref,
}: {
  categories: Home["categories"];
  payees: Home["payees"];
  categoryHref: (categoryId: string | null) => string;
}) {
  const t = useTranslations("Home");
  const flow = useTranslations("LedgerFlow");
  const extras = useTranslations("OverviewExtras");
  const router = useRouter();
  const [by, setBy] = useState<"category" | "payee">("category");
  const rows =
    by === "category"
      ? categories.map((item) => ({
          ...item,
          key: item.key ?? "none",
          title: item.name ?? flow("uncategorized"),
          href: categoryHref(item.key),
          icon: (item.key
            ? (item.icon ?? "other")
            : "uncategorized") as LabelIconName,
        }))
      : payees.map((item) => ({
          ...item,
          key: item.key ?? "",
          title: item.name,
          href: `/app/transactions/payees/view?${new URLSearchParams({ name: item.name })}`,
          icon: null,
        }));
  return (
    <Panel title={t("spentTitle")}>
      <Segmented
        label={t("spentBy")}
        value={by}
        onChange={setBy}
        options={[
          { value: "category", label: t("byCategory") },
          { value: "payee", label: t("byPayee") },
        ]}
      />
      {rows.length === 0 ? (
        <Text tone="muted-foreground" style={{ marginTop: 10 }}>
          {extras(by === "category" ? "categoriesEmpty" : "merchantsEmpty")}
        </Text>
      ) : (
        <View style={{ marginTop: 6 }}>
          {rows.map((row) => (
            <Pressable
              key={row.key}
              accessible
              accessibilityRole="link"
              onPress={() => router.push(appPath(row.href))}
              style={({ pressed }) => [
                styles.spent,
                pressed && { opacity: 0.6 },
              ]}
            >
              <View style={[styles.pair, { alignItems: "center" }]}>
                {row.icon && <LabelIcon icon={row.icon} />}
                <Text numberOfLines={1} style={{ flex: 1 }}>
                  {row.title}
                </Text>
                <Money weight="semibold" value={row.amount} />
              </View>
              <ShareBar
                size="sm"
                parts={[
                  {
                    key: "accounts",
                    share: row.shares.accounts,
                    tone: "trail",
                  },
                  {
                    key: "cards",
                    share: row.shares.cards,
                    tone: "trail",
                    planned: true,
                  },
                ]}
              />
            </Pressable>
          ))}
          {rows.some((row) => row.shares.cards > 0) && (
            <View style={{ marginTop: 8 }}>
              <Legend
                items={[
                  { tone: "trail", label: t("legendAccounts") },
                  { tone: "trail", planned: true, label: t("legendCards") },
                ]}
              />
            </View>
          )}
        </View>
      )}
    </Panel>
  );
}

export function GoalsBlock({ goals }: { goals: Month["goals"] }) {
  const t = useTranslations("OverviewExtras");
  const planning = useTranslations("PlanningExtras");
  const masked = useMasked();
  const some = goals.length > 0;
  return (
    <Panel
      title={t("goalsTitle")}
      href="/app/planning/goals"
      action={some ? t("open") : t("goalsFirst")}
      label={some ? t("goalsOpen") : undefined}
    >
      {!some && <Text tone="muted-foreground">{t("goalsEmpty")}</Text>}
      <View style={{ gap: 16 }}>
        {goals.map((goal) => (
          <View key={goal.id} style={{ gap: 4 }}>
            <View style={styles.pair}>
              <Text numberOfLines={1} style={{ flex: 1 }}>
                {goal.name}
              </Text>
              <Text tone="muted-foreground">
                {masked(`${Math.floor(goal.percent ?? 0)}%`)}
              </Text>
            </View>
            <GoalTrail percent={goal.percent ?? 0} label={goal.name} />
            <Text size="small" tone="muted-foreground">
              <Strong tone="foreground">
                <Money inline value={goal.reserved} />
              </Strong>
              {goal.target !== null && (
                <>
                  {" "}
                  {planning("of")} <Money inline value={goal.target} />
                </>
              )}
            </Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}

export function WorthBlock({
  position,
  series,
  known,
}: {
  position: Month["position"];
  series: Month["netWorth"];
  known: boolean;
}) {
  const t = useTranslations("OverviewExtras");
  const locale = useLocale();
  const detail = useReadingDetail();
  const recordDay = useRecordDay();
  const month = useMonthName();
  const money = (value: string) => formatMoney(value, locale, "BRL");
  const last = series.length - 1;
  const total = position?.total ?? null;
  return (
    <Panel
      title={t("netWorth")}
      href="/app/investments/net-worth"
      action={t("open")}
      label={t("netWorthOpen")}
    >
      <Money
        size="title"
        weight="semibold"
        value={total !== null && (known || !zero.test(total)) ? total : null}
        tone="auto"
      />
      {position?.limited && (
        <Text size="small" tone="muted-foreground">
          {t("positionLimited")}
        </Text>
      )}
      {known && last > 0 && (
        <TrailChart
          smooth
          height={170}
          label={t("netWorthTitle")}
          points={series.map((point, index) => ({
            x: index / last,
            value: point.total,
            detail: detail(
              recordDay(point.date),
              t("netWorth"),
              money(point.total),
            ),
            mark: index === last ? "today" : point.limited ? "plan" : "done",
            ...(index === last || index === 0
              ? { label: money(point.total) }
              : {}),
          }))}
          axis={series.map((point, index) => ({
            x: index / last,
            text: month(point.date, "short"),
          }))}
        />
      )}
    </Panel>
  );
}

export function HistoryBlock({
  points,
}: {
  points: readonly {
    month: string;
    href: string;
    income: string;
    expense: string;
  }[];
}) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const month = useMonthName();
  return (
    <Panel title={t("historyTitle")}>
      <View style={{ gap: 12 }}>
        <Legend
          items={[
            { tone: "chart-income", label: t("cameIn") },
            { tone: "chart-expense", label: t("wentOut") },
          ]}
        />
        <ColumnsChart
          fills={["chart-income", "chart-expense"]}
          label={t("historyLabel")}
          columns={points.map((point, index) => ({
            key: point.month,
            label: month(point.month, "short"),
            values: [point.income, point.expense],
            href: point.href,
            current: index === points.length - 1,
            name: t("historyPoint", {
              month: month(point.month),
              income: formatMoney(point.income, locale),
              expense: formatMoney(point.expense, locale),
            }),
          }))}
        />
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    borderRadius: radii.xl,
    borderCurve: "continuous",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  note: { flexDirection: "row", alignItems: "center", gap: 6 },
  pair: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 10,
  },
  under: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  limit: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 8 },
  left: { borderTopWidth: 2, paddingTop: 10, gap: 4 },
  spent: { paddingVertical: 8, gap: 6 },
});

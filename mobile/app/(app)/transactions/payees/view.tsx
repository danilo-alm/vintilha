import { SectionList, StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePayeeDetail } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import type { PayeeRecord } from "@/modules/transactions/read-models/payees";
import { PayeeColumns, recordHref } from "~/entries/payee-parts";
import { ListCard } from "~/entries/pieces";
import {
  Anchor,
  Badge,
  EmptyState,
  gap,
  LoadError,
  Loading,
  Notice,
  Row,
  Screen,
  usePullToRefresh,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type Detail = NonNullable<ReturnType<typeof usePayeeDetail>["data"]>;
type Payee = NonNullable<Detail["payee"]>;

/** One payee: how much in all, by month, and each time. */
export default function PayeeView() {
  const { name = "" } = useLocalSearchParams<{ name?: string }>();
  const t = useTranslations("Payees");
  const monthName = useMonthName();
  const router = useRouter();
  const refresh = usePullToRefresh();
  const { data, error, retry } = usePayeeDetail(name);
  const title = <Stack.Screen options={{ title: data?.payee?.name ?? name }} />;
  if (error)
    return (
      <>
        {title}
        <LoadError retry={retry} />
      </>
    );
  if (!data)
    return (
      <>
        {title}
        <Loading blocks={[330, 300]} />
      </>
    );
  const { payee, accounts, cards, labels } = data;
  if (!payee)
    return (
      <>
        {title}
        <Screen>
          <EmptyState
            title={t("notFoundTitle")}
            note={t("notFound")}
            action={{
              title: t("seePayees"),
              onPress: () =>
                router.replace("/transactions?view=payees" as never),
            }}
          />
        </Screen>
      </>
    );
  const placeName = (id: string | null) =>
    [...accounts, ...cards].find((place) => place.id === id)?.nickname;
  const categoryName = (id: string | null) =>
    labels.find((label) => label.id === id)?.name;
  const category = categoryName(payee.categoryId);
  // What is the same every time is said once, over the list.
  const same = [
    placeName(payee.placeId),
    category && t("inCategory", { name: category }),
  ]
    .filter(Boolean)
    .join(", ");
  const about = (record: PayeeRecord) =>
    [
      record.description !== payee.name && record.description,
      payee.placeId === null && placeName(record.placeId),
      payee.categoryId === null && categoryName(record.categoryId),
      record.isolated && t("installment"),
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <>
      {title}
      <SectionList
        sections={payee.months.map((month) => ({
          ...month,
          data: month.records,
        }))}
        keyExtractor={(record) => `${record.source}-${record.id}`}
        contentInsetAdjustmentBehavior="automatic"
        stickySectionHeadersEnabled={false}
        refreshControl={refresh}
        contentContainerStyle={{ paddingBottom: spacing[8] }}
        ListHeaderComponent={
          <View style={styles.top}>
            <Summary payee={payee} />
            <LeftOut left={payee.left} />
            <View style={{ paddingTop: 8, paddingHorizontal: 4 }}>
              <Text size="heading" weight="semibold" accessibilityRole="header">
                {t("records")}
              </Text>
              {!!same && (
                <Text size="small" tone="muted-foreground">
                  {same}
                </Text>
              )}
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.month}>
            <Text weight="semibold">{capital(monthName(section.month))}</Text>
            <Money signed tone="muted-foreground" value={section.net} />
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const last = index === section.data.length - 1;
          return (
            <ListCard first={index === 0} last={last}>
              <Record record={item} about={about(item)} last={last} />
            </ListCard>
          );
        }}
      />
    </>
  );
}

function Summary({ payee }: { payee: Payee }) {
  const t = useTranslations("Payees");
  const monthName = useMonthName();
  return (
    <Anchor style={{ gap: 14 }}>
      {payee.figures.map((figure, index) => (
        <View key={figure}>
          <Text tone="muted-foreground">
            {index === 0 && payee.times > 0
              ? t("sinceTimes", {
                  figure: t(figure),
                  month: monthName(payee.since),
                  count: payee.times,
                })
              : t(figure)}
          </Text>
          <Money
            size={index === 0 ? "total" : "title"}
            weight="semibold"
            value={payee[figure]}
          />
          {index === 0 && payee.average !== null && (
            <Text tone="muted-foreground">
              {t.rich("average", {
                amount: () => (
                  <Money key="amount" inline value={payee.average} />
                ),
              })}
            </Text>
          )}
        </View>
      ))}
      <PayeeColumns payee={payee} />
    </Anchor>
  );
}

function LeftOut({ left }: { left: Payee["left"] }) {
  const t = useTranslations("Payees");
  const parts = [
    left.pending > 0 && t("leftPending", { count: left.pending }),
    left.isolated > 0 && t("leftIsolated", { count: left.isolated }),
    left.unconverted > 0 && t("leftUnconverted", { count: left.unconverted }),
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <Notice tone="neutral">{`${t("leftOut")} ${parts.join(", ")}`}</Notice>
  );
}

function Record({
  record,
  about,
  last,
}: {
  record: PayeeRecord;
  about: string;
  last: boolean;
}) {
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const converted = record.value !== null;
  return (
    <Row
      last={last}
      href={recordHref(record)}
      title={
        <View style={styles.title}>
          <Text weight="medium">
            {t("onDay", { day: Number(record.date.slice(8)) })}
          </Text>
          {record.pending && <Badge tone="warning">{flow("pending")}</Badge>}
        </View>
      }
      note={about || undefined}
      value={
        <Money
          signed
          weight="semibold"
          value={record.value ?? record.amount}
          currency={converted ? "BRL" : record.currency}
          tone={record.kind === "income" ? "success" : undefined}
        />
      }
      valueNote={
        !converted ? (
          <Text size="caption" weight="medium" tone="warning">
            {x("noRate")}
          </Text>
        ) : record.currency !== "BRL" ? (
          <Money
            size="caption"
            tone="muted-foreground"
            value={record.amount}
            currency={record.currency}
          />
        ) : undefined
      }
    />
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing[4], paddingTop: spacing[2], gap },
  month: {
    paddingHorizontal: spacing[5],
    paddingTop: spacing[4],
    paddingBottom: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
});

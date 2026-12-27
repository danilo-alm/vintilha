import { useDeferredValue, type ReactNode } from "react";
import { Pressable, SectionList, StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePayees } from "@/lib/entity-selectors";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { normalized } from "@/modules/transactions/domain/ledger";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";
import { payeeRanking } from "@/modules/transactions/read-models/payees";
import { ListCard } from "~/entries/pieces";
import { appPath } from "~/navigation";
import { ShareBar } from "~/ui/charts";
import { useBarSearch } from "~/ui/bar-search";
import { AreaTitle, HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import {
  EmptyState,
  gap,
  LoadError,
  Loading,
  Screen,
  usePullToRefresh,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Ranked = ReturnType<typeof payeeRanking>["out"]["items"][number];

/** Everyone the money went to or came from, by value. */
export function PayeesList({ tabs }: { tabs: ReactNode }) {
  const area = useTranslations("LedgerFlow");
  const t = useTranslations("Payees");
  const monthName = useMonthName();
  const refresh = usePullToRefresh();
  const { data, error, retry } = usePayees();
  const finder = useBarSearch(t("search"));
  const search = useDeferredValue(normalized(finder.typed));
  const some = !!data?.length;
  const title = (
    <>
      <Stack.Screen
        options={{
          title: area("title"),
          headerSearchBarOptions: finder.options,
        }}
      />
      <AreaTitle>{area("title")}</AreaTitle>
      <HeaderActions onSearch={some ? finder.open : undefined} />
    </>
  );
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
        <Loading blocks={[420, 200]} />
      </>
    );
  if (!some)
    return (
      <>
        {title}
        <Screen>
          {tabs}
          <EmptyState title={t("emptyTitle")} note={t("emptyNote")} />
        </Screen>
      </>
    );
  const ranking = payeeRanking(data.filter(({ key }) => key.includes(search)));
  const sections = (["out", "in"] as const)
    .map((side) => ({
      side,
      since: ranking[side].since,
      data: ranking[side].items,
    }))
    .filter((section) => section.data.length > 0);
  return (
    <>
      {title}
      <SectionList
        sections={sections}
        keyExtractor={(payee) => payee.key}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        refreshControl={refresh}
        contentContainerStyle={{ paddingBottom: spacing[8] }}
        ListHeaderComponent={
          <View
            style={{ paddingHorizontal: spacing[4], paddingTop: spacing[2] }}
          >
            {tabs}
          </View>
        }
        ListEmptyComponent={
          <View style={{ padding: spacing[4] }}>
            <EmptyState title={t("noMatchTitle")} note={t("noMatchNote")} />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text size="heading" weight="semibold" accessibilityRole="header">
                {t(section.side === "out" ? "outTitle" : "inTitle")}
              </Text>
              <Text size="small" tone="muted-foreground">
                {t(section.side === "out" ? "outNote" : "inNote", {
                  count: section.data.length,
                  since: section.since ? monthName(section.since) : "",
                })}
              </Text>
            </View>
            <Help label={t(section.side === "out" ? "spent" : "received")}>
              {t("totalsHelp")}
            </Help>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <ListCard
            first={index === 0}
            last={index === section.data.length - 1}
          >
            <PayeeRow
              payee={item}
              side={section.side}
              last={index === section.data.length - 1}
            />
          </ListCard>
        )}
      />
    </>
  );
}

function PayeeRow({
  payee,
  side,
  last,
}: {
  payee: Ranked;
  side: "out" | "in";
  last: boolean;
}) {
  const t = useTranslations("Payees");
  const colors = useColors();
  const router = useRouter();
  const recordDay = useRecordDay();
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.push(appPath(payeeHref(payee.name)))}
      style={({ pressed }) => [
        { paddingHorizontal: spacing[4] },
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      <View
        style={[
          styles.row,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.divider,
          },
        ]}
      >
        <View style={styles.pair}>
          <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
            {payee.name}
          </Text>
          <Money
            weight="semibold"
            value={payee.amount}
            tone={side === "in" ? "success" : undefined}
          />
        </View>
        <ShareBar
          size="sm"
          parts={[
            {
              key: side,
              share: payee.share,
              tone: side === "in" ? "chart-income" : "trail",
            },
          ]}
        />
        <Text size="small" tone="muted-foreground">
          {t("cardMeta", { count: payee.count, date: recordDay(payee.last) })}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing[5],
    paddingTop: spacing[4],
    paddingBottom: gap,
    flexDirection: "row",
    alignItems: "center",
    gap,
  },
  row: { paddingVertical: 12, gap: 6 },
  pair: { flexDirection: "row", alignItems: "baseline", gap: 12 },
});

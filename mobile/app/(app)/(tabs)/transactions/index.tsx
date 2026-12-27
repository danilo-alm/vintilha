import { useDeferredValue, type ReactNode } from "react";
import { FlatList, ScrollView, View } from "react-native";
import {
  Stack,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { canonicalQuery } from "@/lib/canonical-query";
import { useNoMovementsYet } from "@/lib/empty-space";
import {
  useCardPurchasesIn,
  useCardPurchasesOf,
  useLedgerResult,
  useLedgerSupport,
} from "@/lib/entity-selectors";
import { useMonthName, usePeriod } from "@/lib/use-day-month";
import { cardCategoryHref } from "@/modules/cards/presentation/category-href";
import { institutions } from "@/modules/institutions/catalog";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import {
  inEveryDate,
  inMonth,
  ledgerFilters,
  wholeMonth,
} from "@/modules/transactions/presentation/ledger-period";
import {
  ledgerPending,
  ledgerRows,
} from "@/modules/transactions/read-models/ledger-rows";
import { EntryRow } from "~/entries/entry-row";
import {
  addressOf,
  filterKeys,
  offerFilters,
  routeParams,
  type FilterKey,
} from "~/entries/filters";
import {
  LedgerCategories,
  LedgerOutside,
  LedgerSummary,
} from "~/entries/ledger-summary";
import { Chip, ListCard } from "~/entries/pieces";
import { appPath } from "~/navigation";
import { useBarSearch } from "~/ui/bar-search";
import { FloatingAdd, floatingAddRoom } from "~/ui/floating-add";
import { PayeesList } from "~/entries/payees-list";
import { Segmented } from "~/forms/fields";
import { AreaTitle, HeaderActions } from "~/ui/header-actions";
import {
  Button,
  Card,
  EmptyState,
  gap,
  LoadError,
  Loading,
  Notice,
  Screen,
  usePullToRefresh,
} from "~/ui/layout";
import { MonthSwitcher } from "~/ui/month-switcher";
import { Text } from "~/ui/text";

/** The same two sides as on the web: what happened, and with whom. */
export default function TransactionsArea() {
  const t = useTranslations("LedgerFlow");
  const payees = useTranslations("Payees");
  const navigation = useNavigation();
  const side = useLocalSearchParams().view === "payees" ? "payees" : "entries";
  const tabs = (
    <Segmented
      label={t("title")}
      value={side}
      options={[
        { value: "entries", label: t("title") },
        { value: "payees", label: payees("title") },
      ]}
      onChange={(next) =>
        navigation.setParams({
          view: next === "payees" ? next : undefined,
        } as never)
      }
    />
  );
  return side === "payees" ? (
    <PayeesList tabs={tabs} />
  ) : (
    <Transactions tabs={tabs} />
  );
}

function Transactions({ tabs }: { tabs: ReactNode }) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const l = useTranslations("Ledger");
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams();
  const monthName = useMonthName();
  const period = usePeriod();
  const nothingYet = useNoMovementsYet();
  const refresh = usePullToRefresh();
  const today = todayInBrazil();
  const finder = useBarSearch(l("searchHint"));
  const search = useDeferredValue(finder.typed.trim());

  const asked = ledgerFilters(addressOf(params), today);
  const query = new URLSearchParams(asked);
  if (search) query.set("q", search);
  const support = useLedgerSupport();
  const ledger = useLedgerResult(canonicalQuery(query.toString()));
  const cardPurchases = useCardPurchasesIn(query.get("categoryId"));
  const onCards = useCardPurchasesOf(
    wholeMonth(query.get("from"), query.get("to")),
  );

  // The filters are the address of the page, so another screen can open it already filtered.
  const go = (next: URLSearchParams) =>
    navigation.setParams(routeParams(next) as never);
  const value = (key: string) => query.get(key) ?? "";
  const quick = (change: Partial<Record<FilterKey, string | null>>) => {
    const next = new URLSearchParams(asked);
    for (const [key, wanted] of Object.entries(change))
      if (wanted) next.set(key, wanted);
      else next.delete(key);
    go(next);
  };
  const clearSearch = finder.clear;
  /** Back to the month of today, with nothing else asked. */
  const reset = () => {
    clearSearch();
    go(inMonth(new URLSearchParams(), today.slice(0, 7)));
  };
  const openFilters = () => {
    offerFilters({ query: asked.toString(), onApply: go });
    router.push("/sheet/transactions/filters" as never);
  };

  const views = support.data?.views ?? [];
  const chrome = (
    <>
      <Stack.Screen
        options={{
          title: t("title"),
          headerSearchBarOptions: finder.options,
        }}
      />
      <AreaTitle>{t("title")}</AreaTitle>
      <HeaderActions onSearch={finder.open} />
    </>
  );

  if (support.error || ledger.error)
    return (
      <>
        {chrome}
        <LoadError
          retry={() => {
            support.retry();
            ledger.retry();
          }}
        />
      </>
    );
  if (!support.data || !ledger.data)
    return (
      <>
        {chrome}
        <Loading blocks={[40, 150, 40, 420]} />
      </>
    );
  const { accounts, labels } = support.data;
  const result = ledger.data.invalid ? null : ledger.data.result;
  const month = wholeMonth(value("from"), value("to"));
  const accountIds = query.getAll("accountIds");
  const nameOf = (list: readonly { id: string; name: string }[], id: string) =>
    list.find((item) => item.id === id)?.name ?? id;
  const accountName = (id: string) =>
    accounts.find((account) => account.id === id)?.nickname ?? id;
  const shown = (key: FilterKey, wanted: string) => {
    switch (key) {
      case "accountId":
        return accountName(wanted);
      case "institutionId":
        return nameOf(institutions, wanted);
      case "kind":
        return t(`kindOne_${wanted as "income"}`);
      case "status":
        return t(wanted as "pending");
      case "origin":
        return wanted === "manual"
          ? t("manual")
          : x(wanted === "import" ? "originImport" : "originReconciliation");
      case "categoryId":
        return wanted === uncategorizedCategory
          ? t("uncategorized")
          : nameOf(labels, wanted);
      case "tagId":
        return nameOf(labels, wanted);
      case "from":
      case "to":
        return period.day(wanted);
      default:
        return wanted;
    }
  };
  const filterName = (key: FilterKey) =>
    key === "q"
      ? t("searchFilter")
      : key === "min"
        ? t("minimumShort")
        : key === "max"
          ? t("maximumShort")
          : key === "accountId"
            ? x("account")
            : t(key);
  const pendingOnly = asked.get("status") === "pending";
  const uncategorizedOnly = asked.get("categoryId") === uncategorizedCategory;
  const active = filterKeys
    .map((key) => ({ key, wanted: asked.get(key) ?? "" }))
    // A whole month is the month of the page, and the quick chips already say they are on.
    .filter(
      ({ key, wanted }) =>
        wanted &&
        !(month && (key === "from" || key === "to")) &&
        !(key === "status" && pendingOnly) &&
        !(key === "categoryId" && uncategorizedOnly),
    );
  const filtered =
    active.length + accountIds.length > 0 || pendingOnly || uncategorizedOnly;

  if (nothingYet && !filtered && !search)
    return (
      <>
        {chrome}
        <Screen>
          <EmptyState
            title={t(accounts.length ? "firstTitle" : "firstAccountTitle")}
            note={t(accounts.length ? "firstNote" : "firstAccountNote")}
            action={
              accounts.length
                ? {
                    title: t("new"),
                    onPress: () => router.push("/sheet/transactions/new"),
                  }
                : {
                    title: x("newShort"),
                    onPress: () => router.push("/sheet/accounts/new"),
                  }
            }
          />
        </Screen>
      </>
    );

  const covered = month
    ? l("inPeriod", { period: monthName(month) })
    : value("from") && value("to")
      ? period.range(value("from"), value("to"))
      : value("from")
        ? t("periodFrom", { date: period.day(value("from")) })
        : value("to")
          ? t("periodTo", { date: period.day(value("to")) })
          : l("inAll");
  const counts = result && ledgerPending(result.entries);
  const rows = result
    ? ledgerRows(result.entries, [
        ...result.evidence,
        ...result.pending,
        ...result.unconverted,
      ])
    : [];
  const accountById = new Map(accounts.map((item) => [item.id, item]));
  const labelById = new Map(labels.map((item) => [item.id, item]));
  const thisMonth = today.slice(0, 7);
  const count = (name: string, many?: number) =>
    many === undefined ? name : `${name} ${many}`;

  /** Something is written between the chips and the list. */
  const said =
    cardPurchases.length > 0 || !rows.length || !!result?.unconverted.length;

  const header = (
    <View style={{ gap, paddingBottom: gap }}>
      <View style={{ paddingHorizontal: spacing[4], gap }}>
        {tabs}
        {month ? (
          <MonthSwitcher
            month={month}
            onChange={(next) => go(inMonth(asked, next))}
          />
        ) : (
          <View
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[3],
            }}
          >
            <Text size="heading" weight="semibold" style={{ flex: 1 }}>
              {capital(value("from") || value("to") ? covered : t("periodAll"))}
            </Text>
            <Text
              weight="semibold"
              tone="primary"
              accessibilityRole="button"
              onPress={() => go(inMonth(asked, thisMonth))}
              style={{ paddingVertical: 12 }}
            >
              {l("seeMonth", { month: monthName(thisMonth) })}
            </Text>
          </View>
        )}
        {result && rows.length > 0 && (
          <LedgerSummary
            result={result}
            onCards={filtered || search ? null : onCards}
            onNarrow={(kind) => quick({ kind, status: "posted" })}
          />
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing[4], gap: 8 }}
        accessibilityLabel={t("quickViews")}
      >
        <Chip
          title={l("filters")}
          icon={{
            ios: "line.3.horizontal.decrease",
            android: "filter_list",
          }}
          onPress={openFilters}
        />
        {/* With nothing to show, a shortcut would only take the place of one that helps. */}
        {(pendingOnly || !!counts?.pending) && (
          <Chip
            title={count(t("pendingView"), counts?.pending)}
            on={pendingOnly}
            onPress={() => quick({ status: pendingOnly ? null : "pending" })}
          />
        )}
        {(uncategorizedOnly || !!counts?.uncategorized) && (
          <Chip
            title={count(t("uncategorizedView"), counts?.uncategorized)}
            on={uncategorizedOnly}
            onPress={() =>
              quick({
                categoryId: uncategorizedOnly ? null : uncategorizedCategory,
                kind: null,
              })
            }
          />
        )}
        {views.map((view) => (
          <Chip
            key={view.id}
            title={view.name}
            onPress={() => {
              clearSearch();
              go(
                filtersQuery({
                  ...view.filters,
                  ...(view.min ? { min: view.min } : {}),
                  ...(view.max ? { max: view.max } : {}),
                }),
              );
            }}
          />
        ))}
      </ScrollView>
      {(active.length > 0 || accountIds.length > 0) && (
        <View
          accessibilityLabel={t("activeFilters")}
          style={{
            paddingHorizontal: spacing[4],
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
          }}
        >
          {active.map(({ key, wanted }) => {
            const text = shown(key, wanted);
            return (
              <Chip
                key={key}
                on
                removable
                title={`${filterName(key)}: ${text}`}
                accessibilityLabel={t("removeFilter", {
                  label: filterName(key),
                  value: text,
                })}
                onPress={() => quick({ [key]: null })}
              />
            );
          })}
          {accountIds.map((id) => (
            <Chip
              key={id}
              on
              removable
              title={`${x("account")}: ${accountName(id)}`}
              accessibilityLabel={t("removeFilter", {
                label: x("account"),
                value: accountName(id),
              })}
              onPress={() => {
                const next = new URLSearchParams(asked);
                next.delete("accountIds");
                for (const other of accountIds)
                  if (other !== id) next.append("accountIds", other);
                go(next);
              }}
            />
          ))}
          <Text
            weight="semibold"
            tone="primary"
            accessibilityRole="button"
            onPress={reset}
            style={{ paddingVertical: 12, paddingHorizontal: 4 }}
          >
            {t("reset")}
          </Text>
        </View>
      )}
      <View
        style={{
          paddingHorizontal: spacing[4],
          gap,
          marginTop: said ? 0 : -gap,
        }}
      >
        {cardPurchases.length > 0 && (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text tone="muted-foreground">{x("cardPurchases")}</Text>
            {cardPurchases.map((card) => (
              <Chip
                key={card.id}
                title={`${card.nickname} (${card.count})`}
                onPress={() =>
                  router.push(
                    appPath(cardCategoryHref(card.id, value("categoryId"))),
                  )
                }
              />
            ))}
          </View>
        )}
        {!result && (
          <Notice tone="danger" action={{ title: t("reset"), onPress: reset }}>
            {t("invalidFilters")}
          </Notice>
        )}
        {result && result.unconverted.length > 0 && (
          <Notice
            tone="warning"
            action={{
              title: x("rateAction"),
              onPress: () => router.push(appPath("/app/accounts/rates")),
            }}
          >
            {x("unconvertedNote", {
              count: result.unconverted.length,
              currencies: [
                ...new Set(result.unconverted.map((leg) => leg.currency)),
              ].join(", "),
            })}
          </Notice>
        )}
        {result && rows.length === 0 && (
          <Card style={{ gap: spacing[3], paddingVertical: spacing[6] }}>
            <Text size="heading" weight="semibold">
              {value("q")
                ? l("nothingFound", { text: value("q"), period: covered })
                : filtered
                  ? l("nothingFiltered", { period: covered })
                  : l("nothingIn", { period: covered })}
            </Text>
            {(value("from") || value("to")) && (
              <Button
                variant="soft"
                title={l(value("q") ? "searchAll" : "everyDate")}
                onPress={() =>
                  go(
                    value("q")
                      ? new URLSearchParams(
                          asked.get("q") ? { q: asked.get("q")! } : {},
                        )
                      : inEveryDate(asked),
                  )
                }
              />
            )}
            {(filtered || !!search) && (
              <Button variant="ghost" title={l("clearAll")} onPress={reset} />
            )}
          </Card>
        )}
      </View>
    </View>
  );

  return (
    <>
      {chrome}
      <FlatList
        data={rows}
        keyExtractor={(row) => row.entry.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: spacing[2],
          paddingBottom: floatingAddRoom,
        }}
        refreshControl={refresh}
        ListHeaderComponent={header}
        ListFooterComponent={
          result && rows.length > 0 ? (
            <View style={{ padding: spacing[4], paddingTop: gap, gap }}>
              <LedgerOutside result={result} />
              <LedgerCategories
                result={result}
                labels={labelById}
                onNarrow={(categoryId) => quick({ categoryId })}
              />
            </View>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <ListCard first={index === 0} last={index === rows.length - 1}>
            <EntryRow
              row={item}
              accounts={accountById}
              labels={labelById}
              first={index === 0}
            />
          </ListCard>
        )}
      />
      <FloatingAdd
        tab
        add={{
          label: t("new"),
          href: `/sheet/transactions/new${value("accountId") ? `?accountId=${value("accountId")}` : ""}`,
        }}
      />
    </>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

import { useState } from "react";
import { Linking, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useAccountDetail } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import { useAccountPlace } from "@/modules/accounts/components/account-place";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import {
  accountViewFilter,
  accountViews,
  normalizeAccountView,
  type AccountView,
} from "@/modules/transactions/presentation/account-history";
import { ledgerRows } from "@/modules/transactions/read-models/ledger-rows";
import type { AccountPage } from "~/accounts/fields";
import { WriteNotice, useConfirm } from "~/cards/parts";
import { useWrite } from "~/data/use-write";
import { EntryRow } from "~/entries/entry-row";
import { Chip } from "~/entries/pieces";
import { offerOptions } from "~/forms/options";
import {
  trailMarks,
  useTrailAxis,
} from "@/modules/planning/components/trail-marks";
import { appPath } from "~/navigation";
import { apiOrigin } from "~/session/api";
import { TrailChart } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { barIcons } from "~/ui/bar-icons";
import { HeaderActions } from "~/ui/header-actions";
import { InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  Badge,
  BlockTitle,
  Button,
  Card,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

export default function AccountDetail() {
  const { id, view: asked } = useLocalSearchParams<{
    id: string;
    view?: string;
  }>();
  // Each history view starts again at its latest month.
  const [open, setOpen] = useState<{ view: AccountView; months: number }>({
    view: normalizeAccountView(asked),
    months: 1,
  });
  const { data, error, retry } = useAccountDetail(id, open.view, open.months);
  const t = useTranslations("PersistentAccounts");
  if (!data || error || data.missing)
    return (
      <>
        <Stack.Screen options={{ title: data?.missing ? t("notFound") : "" }} />
        {error ? (
          <LoadError retry={retry} />
        ) : !data ? (
          <Loading blocks={[28, 340, 320]} />
        ) : (
          <Screen>
            <Notice tone="warning">{t("notFoundNote")}</Notice>
          </Screen>
        )}
      </>
    );
  return (
    <Page
      page={data.page}
      view={open.view}
      onView={(view) => setOpen({ view, months: 1 })}
      onMore={() => setOpen({ ...open, months: data.page.months.length + 1 })}
    />
  );
}

function Page({
  page,
  view,
  onView,
  onMore,
}: {
  page: AccountPage;
  view: AccountView;
  onView: (view: AccountView) => void;
  onMore: () => void;
}) {
  const { account, summary, hasMovements } = page;
  const { id } = account;
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const ledger = useTranslations("LedgerFlow");
  const router = useRouter();
  const confirm = useConfirm();
  const { pending, error, send } = useWrite();
  const { place } = useAccountPlace()(account, { whole: true });
  const { reference, positions } = summary;
  const settled = !!reference || !!positions;
  const foreign = account.currency !== presentationCurrency;
  const newEntry = `/sheet/transactions/new?accountId=${id}`;
  const balance = `/sheet/accounts/${id}/balance`;
  const archive = (archived: boolean) =>
    void send(`/api/accounts/${id}`, "PATCH", {
      action: "archive",
      version: account.version,
      archived,
    });
  return (
    <>
      <Stack.Screen options={{ title: account.nickname }} />
      <HeaderActions>
        <Stack.Toolbar.Menu
          icon={barIcons.more}
          iconRenderingMode="template"
          accessibilityLabel={t("moreActions")}
        >
          <Stack.Toolbar.MenuAction
            icon="pencil"
            hidden={account.archived}
            onPress={() => router.push(appPath(`/sheet/accounts/${id}/edit`))}
          >
            {t("edit")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="plusminus"
            hidden={account.archived || !reference || !!positions}
            onPress={() => router.push(appPath(balance))}
          >
            {b("formRevise")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="archivebox"
            onPress={() =>
              account.archived
                ? archive(false)
                : confirm(
                    t("archive"),
                    t("archiveNote"),
                    t("archiveShort"),
                    () => archive(true),
                    false,
                  )
            }
          >
            {t(account.archived ? "restore" : "archive")}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </HeaderActions>
      <Screen>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
          }}
        >
          <InstitutionMark
            institutionId={account.institutionId}
            type={account.type}
            size={24}
          />
          <Text tone="muted-foreground" style={{ flexShrink: 1 }}>
            {place}
            {foreign && `, ${account.currency}`}
          </Text>
          {account.archived && <Badge tone="neutral">{t("archivedOne")}</Badge>}
        </View>
        <WriteNotice error={error} />
        {account.archived && (
          <Button
            variant="soft"
            title={t("restore")}
            pending={pending}
            onPress={() => archive(false)}
          />
        )}
        <Anchor>
          <Balance page={page} />
          {!settled && !account.archived && (
            <Button
              title={b("formNew")}
              style={{ marginTop: spacing[4] }}
              onPress={() => router.push(appPath(balance))}
            />
          )}
        </Anchor>
        {positions && (
          <Card flush>
            <Row
              last
              title={extras("positions")}
              value={<Text weight="semibold">{positions.count}</Text>}
              href="/app/investments"
            />
          </Card>
        )}
        {positions?.partial && (
          <Notice tone="warning">{extras("positionsPartial")}</Notice>
        )}
        {foreign && summary.balance && !summary.presentation && (
          <Notice
            tone="warning"
            action={{
              title: extras("setRate"),
              onPress: () =>
                router.push(
                  appPath(`/sheet/accounts/rate?currency=${account.currency}`),
                ),
            }}
          >
            {extras("noRateDetail")}
          </Notice>
        )}
        {reference && !positions && summary.movementsBeforeReference > 0 && (
          <Notice
            tone="warning"
            action={
              summary.earlierOpening
                ? {
                    title: b("countThem"),
                    onPress: () =>
                      router.push(appPath(`${balance}?calculated=true`)),
                  }
                : undefined
            }
          >
            {b("reviewNote", { count: summary.movementsBeforeReference })}
          </Notice>
        )}
        <History page={page} view={view} onView={onView} onMore={onMore} />
        {!positions && (
          <WithBank
            page={page}
            canReconcile={
              (hasMovements || !!page.openReconciliationId) && !account.archived
            }
          />
        )}
      </Screen>
      <FloatingAdd
        add={
          account.archived
            ? undefined
            : { label: ledger("new"), href: newEntry }
        }
      />
    </>
  );
}

/** How much there is today, how it got there, and what it is made of. */
function Balance({ page }: { page: AccountPage }) {
  const { account, summary, trail, income, today } = page;
  const { reference, positions } = summary;
  const { currency } = account;
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const home = useTranslations("Home");
  const format = useFormatter();
  const monthName = useMonthName();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  const longDay = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "long",
      ...(date.startsWith(today.slice(0, 4)) ? {} : { year: "numeric" }),
      timeZone: "UTC",
    });
  const settled = !!reference || !!positions;
  return (
    <>
      <Text tone="muted-foreground">
        {settled ? t("balanceToday") : b("title")}
      </Text>
      <Money
        size="total"
        weight="semibold"
        value={summary.balance}
        currency={currency}
        tone="auto"
      />
      {currency !== presentationCurrency && summary.presentation && (
        <Text>
          ≈ <Money inline value={summary.presentation} />
        </Text>
      )}
      {trail.length > 1 && (
        <View style={{ marginVertical: spacing[3] }}>
          <TrailChart
            zero
            label={t("balanceTrail", { month: monthName(today) })}
            points={trailMarks(trail, {
              today: { label: t("todayMark") },
              income: income && {
                date: income.date,
                label:
                  income.name && income.name.length <= 18
                    ? income.name
                    : home("income"),
              },
              detail: (step) => detail(step, currency),
            })}
            axis={axis(trail[0]!.date, today)}
          />
        </View>
      )}
      <View style={{ gap: 4 }}>
        {!settled && (
          <Text size="small" tone="muted-foreground">
            {b("unavailableNote")}
          </Text>
        )}
        {positions && (
          <Text size="small" tone="muted-foreground">
            {extras("positionsNote")}
          </Text>
        )}
        {reference && !positions && (
          <Text size="small" tone="muted-foreground">
            {t.rich("calculatedFrom", {
              count: summary.movementsCounted,
              date: longDay(reference.date),
              amount: () => (
                <Money
                  key="amount"
                  inline
                  value={reference.amount}
                  currency={currency}
                />
              ),
            })}
          </Text>
        )}
        {summary.aheadCount > 0 && (
          <Text size="small" tone="muted-foreground">
            {t.rich("aheadOut", {
              count: summary.aheadCount,
              amount: () => (
                <Money
                  key="amount"
                  inline
                  value={summary.aheadAmount}
                  currency={currency}
                />
              ),
            })}
          </Text>
        )}
        {summary.pendingCount > 0 && (
          <Text size="small" tone="muted-foreground">
            {t.rich("pendingOut", {
              count: summary.pendingCount,
              amount: () => (
                <Money
                  key="amount"
                  inline
                  value={summary.pendingAmount}
                  currency={currency}
                />
              ),
            })}
          </Text>
        )}
      </View>
    </>
  );
}

function History({
  page: { account, result, months, nextMonth, accounts, labels },
  view,
  onView,
  onMore,
}: {
  page: AccountPage;
  view: AccountView;
  onView: (view: AccountView) => void;
  onMore: () => void;
}) {
  const t = useTranslations("PersistentAccounts");
  const router = useRouter();
  const monthName = useMonthName();
  const title = (month: string) => {
    const name = monthName(month);
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const accountById = new Map(accounts.map((item) => [item.id, item]));
  const labelById = new Map(labels.map((item) => [item.id, item]));
  const outside = [
    ...result.evidence,
    ...result.pending,
    ...result.unconverted,
  ];
  const all = new URLSearchParams({
    accountId: account.id,
    ...accountViewFilter(view),
    period: "all",
  });
  const filter = (
    <Chip
      title={t(`view_${view}`)}
      on={view !== "all"}
      icon={{ ios: "line.3.horizontal.decrease", android: "filter_list" }}
      accessibilityLabel={`${t("movementFilter")}: ${t(`view_${view}`)}`}
      onPress={() => {
        offerOptions({
          title: t("movementFilter"),
          value: view,
          options: accountViews.map((value) => ({
            value,
            label: t(`view_${value}`),
          })),
          onChange: (next) => onView(normalizeAccountView(next)),
        });
        router.push("/sheet/options");
      }}
    />
  );
  if (!months.length)
    return (
      <Card style={{ gap: spacing[2] }}>
        <BlockTitle title={t("movementHistory")}>{filter}</BlockTitle>
        <Text weight="medium">
          {t(view === "all" ? "movementsEmpty" : "filteredMovementsEmpty")}
        </Text>
        <Text tone="muted-foreground">
          {t(
            view !== "all"
              ? "filteredMovementsEmptyNote"
              : account.archived
                ? "archivedMovementsEmptyNote"
                : "movementsEmptyNote",
          )}
        </Text>
      </Card>
    );
  return (
    <Card flush style={{ paddingVertical: spacing[3] }}>
      {months.map(({ month, entryIds }, index) => {
        const ids = new Set(entryIds);
        const rows = ledgerRows(
          result.entries.filter((entry) => ids.has(entry.id)),
          outside,
        );
        return (
          <View key={month}>
            <View
              style={{
                paddingHorizontal: spacing[4],
                marginTop: index > 0 ? spacing[5] : 0,
                marginBottom: spacing[1],
              }}
            >
              <BlockTitle title={title(month)}>
                {index === 0 && filter}
              </BlockTitle>
            </View>
            {rows.map((row, position) => (
              <EntryRow
                key={row.entry.id}
                row={row}
                accounts={accountById}
                labels={labelById}
                contextAccountId={account.id}
                first={position === 0}
              />
            ))}
          </View>
        );
      })}
      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingTop: spacing[3],
          gap: spacing[1],
        }}
      >
        {nextMonth && (
          <Button
            variant="soft"
            title={t("seeMonth", { month: monthName(nextMonth) })}
            onPress={onMore}
          />
        )}
        <Button
          variant="ghost"
          title={t("viewAllMovements")}
          onPress={() => router.push(appPath(`/app/transactions?${all}`))}
        />
      </View>
    </Card>
  );
}

/**
 * The bank's figure next to the calculated one. Neither replaces the other: the difference is shown
 * so it can be explained. Conciliating is still on the website.
 */
function WithBank({
  page: { account, summary, openReconciliationId },
  canReconcile,
}: {
  page: AccountPage;
  canReconcile: boolean;
}) {
  const t = useTranslations("AccountsExtras");
  const m = useTranslations("Mobile");
  const format = useFormatter();
  const { statement, currency } = summary;
  if (!statement && !canReconcile) return null;
  const matches = statement?.result === "matches";
  const line = (label: string, value: string, minus = false) => (
    <View
      accessible
      style={{
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing[3],
      }}
    >
      <Text tone="muted-foreground">{label}</Text>
      <Money
        weight="medium"
        value={value}
        currency={currency}
        sign={minus ? "minus" : undefined}
      />
    </View>
  );
  return (
    <Panel
      title={t("withBank")}
      note={
        statement
          ? t("checkedOn", {
              date: format.dateTime(new Date(`${statement.date}T12:00:00Z`), {
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              }),
            })
          : t("statementEmpty")
      }
    >
      {statement && (
        <>
          {line(t("bankShows"), statement.amount)}
          {statement.calculated !== null &&
            line(t("vintilhaCalculates"), statement.calculated, true)}
          <ToExplain>
            {matches ? (
              <Badge tone="success">{t("statementMatches")}</Badge>
            ) : (
              <Money
                size="heading"
                weight="semibold"
                tone="warning"
                value={statement.difference}
                currency={currency}
              />
            )}
          </ToExplain>
          {!matches && (
            <Text size="small" tone="muted-foreground">
              {statement.difference === null
                ? t("statementNoCalculation")
                : t(
                    statement.result === "above"
                      ? "statementMore"
                      : "statementLess",
                  )}
            </Text>
          )}
        </>
      )}
      {canReconcile && (
        <View style={{ marginTop: spacing[3], gap: spacing[2] }}>
          <Button
            variant="soft"
            title={t(openReconciliationId ? "continueReconcile" : "reconcile")}
            onPress={() =>
              void Linking.openURL(
                `${apiOrigin}/app/reconciliation${openReconciliationId ? `/${openReconciliationId}` : `?accountId=${account.id}`}`,
              )
            }
          />
          <Text size="small" tone="muted-foreground">
            {m("openOnWeb")}
          </Text>
        </View>
      )}
    </Panel>
  );
}

function ToExplain({ children }: { children: React.ReactNode }) {
  const t = useTranslations("AccountsExtras");
  return (
    <View
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing[3],
      }}
    >
      <Text weight="semibold">{t("toExplain")}</Text>
      {children}
    </View>
  );
}

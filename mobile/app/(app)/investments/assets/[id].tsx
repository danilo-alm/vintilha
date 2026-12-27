import { useState, type ReactNode } from "react";
import { Alert, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useAssetDetail } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import {
  eventEffectKey,
  formatDecimal,
} from "@/modules/investments/components/format-decimal";
import { quoteSourceLabel } from "@/modules/investments/components/market-windows";
import { isZeroAmount } from "@/modules/transactions/read-models/amounts";
import { useWrite } from "~/data/use-write";
import { useAssetMarket } from "~/investments/market";
import { MarketPanel } from "~/investments/market-panel";
import {
  AddButton,
  DecimalValue,
  TextButton,
  useDecimal,
  ValueLine,
} from "~/investments/parts";
import type { AssetPage } from "~/investments/use-asset-page";
import { openWeb } from "~/session/web";
import { barIcons } from "~/ui/bar-icons";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import {
  Anchor,
  Badge,
  BlockTitle,
  Card,
  LoadError,
  Loading,
  Notice,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";

type Page = AssetPage;

export default function AssetDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("Investments");
  const query = useAssetDetail(id);
  const page = query.data?.missing ? null : query.data?.page;
  return (
    <>
      <Stack.Screen options={{ title: page?.view.asset.name ?? t("asset") }} />
      {query.error || query.data?.missing ? (
        <LoadError retry={query.retry} />
      ) : page ? (
        <Asset key={id} page={page} />
      ) : (
        <Loading blocks={[180, 300, 240]} />
      )}
    </>
  );
}

function Asset({ page }: { page: Page }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const flow = useTranslations("LedgerFlow");
  const router = useRouter();
  const { error, send } = useWrite();
  const { view, ineligible } = page;
  const { asset } = view;
  const market = useAssetMarket(asset.id, !ineligible);
  const sheet = (path: string) =>
    router.push(`/sheet/investments/${path}?assetId=${asset.id}` as never);
  const configured =
    market.state.status !== "ready" || market.state.view.configured;
  const panel = (
    <MarketPanel
      state={market.state}
      ineligible={ineligible}
      recordable={!asset.archived}
      onRead={market.read}
    />
  );
  const marketFirst = !ineligible && configured;
  return (
    <>
      <HeaderActions>
        <Stack.Toolbar.Menu icon={barIcons.more} iconRenderingMode="template">
          <Stack.Toolbar.MenuAction
            icon="pencil"
            onPress={() =>
              router.push(`/sheet/investments/assets/${asset.id}/edit` as never)
            }
          >
            {t("editAsset")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="square.and.arrow.down"
            onPress={() => openWeb("/app/imports/new?target=operations")}
          >
            {extras("importOperations")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon={asset.archived ? "tray.and.arrow.up" : "archivebox"}
            onPress={() =>
              void send(`/api/investments/assets/${asset.id}`, "PATCH", {
                action: "archive",
                version: asset.version,
                archived: !asset.archived,
              })
            }
          >
            {t(asset.archived ? "restore" : "archive")}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </HeaderActions>
      <Screen>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {asset.ticker && <Badge tone="info">{asset.ticker}</Badge>}
          <Badge tone="info">{t(`class_${asset.assetClass}`)}</Badge>
          {asset.archived && (
            <Badge tone="warning">{t("archivedCount", { count: 1 })}</Badge>
          )}
        </View>
        {error && <Notice tone="danger">{flow(error)}</Notice>}
        <Holding page={page} />
        {marketFirst && panel}
        <Operations page={page} onAdd={() => sheet("operation")} />
        <Positions page={page} onAdd={() => sheet("declaration")} />
        {!marketFirst && panel}
        <Quotes page={page} onAdd={() => sheet("quote")} />
        <Incomes page={page} onAdd={() => sheet("income")} />
        <Events page={page} onAdd={() => sheet("event")} />
      </Screen>
    </>
  );
}

function useDay() {
  const format = useFormatter();
  return (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
}

function Holding({
  page: { holding, realized, accountNames },
}: {
  page: Page;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useDay();
  const money = useMoney();
  const priceHelp = !holding?.price
    ? extras("priceMissing")
    : [
        `${day(holding.price.date)}${holding.priceStale ? ` · ${t("stale")}` : ""}`,
        ...(holding.priceChange !== null
          ? [
              `${extras("priceChangeSince", { date: day(holding.firstReference!.date) })} ${money(holding.priceChange)}`,
            ]
          : []),
      ].join("\n");
  return (
    <Anchor style={{ gap: spacing[2] }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text tone="muted-foreground">{t("marketValue")}</Text>
          <Help label={t("marketValue")}>
            {`${extras("currentPositionNote")} ${extras("declarationRule")}${holding && holding.unrealized === null ? ` ${extras("unrealizedMissing")}` : ""}`}
          </Help>
        </View>
        <Money value={holding?.value ?? null} size="total" weight="semibold" />
        {holding && holding.unrealized !== null && (
          <Text>
            <Money
              inline
              value={holding.unrealized}
              tone="auto"
              weight="semibold"
            />{" "}
            {extras("onCost")}
          </Text>
        )}
      </View>
      <View>
        <ValueLine
          first
          label={t("quantity")}
          help={
            holding
              ? extras("quantityAccounts", { count: holding.accounts.length })
              : extras("quantityMissing")
          }
        >
          <DecimalValue value={holding?.quantity ?? "0"} weight="semibold" />
        </ValueLine>
        {holding &&
          holding.accounts.length > 1 &&
          holding.accounts.map((account) => (
            <ValueLine
              key={account.accountId}
              label={accountNames[account.accountId] ?? ""}
            >
              <DecimalValue value={account.quantity} />
            </ValueLine>
          ))}
        <ValueLine label={t("lastPrice")} help={priceHelp}>
          <Money value={holding?.price?.value ?? null} weight="semibold" />
        </ValueLine>
        <ValueLine
          label={t("knownCost")}
          help={
            holding && holding.knownCost === null
              ? extras("costMissing")
              : undefined
          }
        >
          <Money value={holding?.knownCost ?? null} weight="semibold" />
        </ValueLine>
        <ValueLine label={t("averagePrice")} help={t("averagePriceHint")}>
          <Money value={holding?.averagePrice ?? null} weight="semibold" />
        </ValueLine>
        <ValueLine
          label={extras("realized")}
          help={extras(realized === null ? "realizedMissing" : "realizedHint")}
        >
          <Money value={realized} weight="semibold" />
        </ValueLine>
      </View>
    </Anchor>
  );
}

/** Records of one kind, with the way to add one more; the first few stay in sight. */
function Records<T extends { id: string }>({
  title,
  note,
  add,
  onAdd,
  empty,
  items,
  shown = items.length,
  more,
  children,
}: {
  title: string;
  note: string;
  add: string;
  onAdd: () => void;
  empty: string;
  items: readonly T[];
  shown?: number;
  more?: (count: number) => string;
  children: (item: T, last: boolean) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const seen = all ? items : items.slice(0, shown);
  const rest = items.length - seen.length;
  return (
    <Card flush>
      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingTop: 14,
          paddingBottom: items.length ? 0 : 18,
          gap: 8,
        }}
      >
        <BlockTitle title={title}>
          <Help label={title}>{note}</Help>
          <AddButton label={add} onPress={onAdd} />
        </BlockTitle>
        {!items.length && <Text tone="muted-foreground">{empty}</Text>}
      </View>
      {seen.map((item, index) => (
        <View key={item.id}>{children(item, index === items.length - 1)}</View>
      ))}
      {rest > 0 && more && (
        <View style={{ paddingHorizontal: spacing[4], paddingVertical: 4 }}>
          <TextButton title={more(rest)} onPress={() => setAll(true)} />
        </View>
      )}
    </Card>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Text size="small" tone="muted-foreground" numberOfLines={2}>
      {children}
    </Text>
  );
}

function Operations({ page, onAdd }: { page: Page; onAdd: () => void }) {
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const decimal = useDecimal();
  const router = useRouter();
  const { operations, accountNames, view } = page;
  return (
    <Records
      title={extras("operations")}
      note={extras("operationsNote")}
      add={extras("addOperation")}
      onAdd={onAdd}
      empty={extras("noOperations")}
      items={operations}
      shown={8}
      more={(count) => extras("showAllOperations", { count })}
    >
      {(operation, last) => (
        <Row
          last={last}
          title={
            <Text weight="medium">
              {extras(`op_${operation.type}`)} · {decimal(operation.quantity)} ×{" "}
              <Money inline value={operation.unitPrice} />
            </Text>
          }
          note={
            <>
              <Note>
                {day(operation.date)} · {accountNames[operation.accountId]}
                {operation.source === "import" &&
                  ` · ${extras("sourceImport")}`}
              </Note>
              {!isZeroAmount(operation.costs) && (
                <Note>
                  {extras("costsLabel")}{" "}
                  <Money inline value={operation.costs} />
                </Note>
              )}
              {!!operation.note && <Note>{operation.note}</Note>}
            </>
          }
          value={<Money value={operation.total} weight="semibold" />}
          valueNote={extras(`total_${operation.type}`)}
          onPress={() =>
            router.push(
              `/sheet/investments/operation?assetId=${view.asset.id}&id=${operation.id}` as never,
            )
          }
        />
      )}
    </Records>
  );
}

function Positions({ page, onAdd }: { page: Page; onAdd: () => void }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const router = useRouter();
  const { view, accountNames } = page;
  return (
    <Records
      title={t("positions")}
      note={t("positionsNote")}
      add={t("declarePosition")}
      onAdd={onAdd}
      empty={t("noPositions")}
      items={view.declarations}
    >
      {(item, last) => (
        <Row
          last={last}
          title={<DecimalValue value={item.quantity} weight="medium" />}
          note={
            <>
              <Note>{accountNames[item.accountId]}</Note>
              <Note>
                {day(item.effectiveDate)} · {t(`cause_${item.cause}`)}
              </Note>
              {item.difference !== null && (
                <Text size="small" tone="muted-foreground">
                  {extras("differenceLabel")}{" "}
                  <DecimalValue
                    value={item.difference}
                    size="small"
                    tone="muted-foreground"
                  />
                </Text>
              )}
              {!!item.note && <Note>{item.note}</Note>}
            </>
          }
          value={<Money value={item.costTotal} weight="medium" />}
          valueNote={t("costShort")}
          onPress={() =>
            router.push(
              `/sheet/investments/declaration?assetId=${view.asset.id}&id=${item.id}` as never,
            )
          }
        />
      )}
    </Records>
  );
}

function Quotes({ page, onAdd }: { page: Page; onAdd: () => void }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const market = useTranslations("InvestmentsMarket");
  const day = useRecordDay();
  const router = useRouter();
  const { asset, quotes } = page.view;
  const source = (name: string) =>
    quoteSourceLabel(name, "none", {
      market: market("sourceMarket"),
      operation: market("sourceOperation"),
      connection: market("sourceConnection"),
    });
  return (
    <Records
      title={t("quotes")}
      note={
        asset.assetClass === "crypto" ? extras("cryptoNote") : t("quotesNote")
      }
      add={t("addQuote")}
      onAdd={onAdd}
      empty={market("noRecordedQuotes")}
      items={quotes}
      shown={5}
      more={(count) => extras("showAllQuotes", { count })}
    >
      {(quote, last) => (
        <Row
          last={last}
          title={day(quote.date)}
          note={[t(`nature_${quote.nature}`), source(quote.source)]
            .filter(Boolean)
            .join(" · ")}
          value={<Money value={quote.price} weight="medium" />}
          onPress={() =>
            router.push(
              `/sheet/investments/quote?assetId=${asset.id}&id=${quote.id}` as never,
            )
          }
        />
      )}
    </Records>
  );
}

function Incomes({ page, onAdd }: { page: Page; onAdd: () => void }) {
  const t = useTranslations("Investments");
  const flow = useTranslations("LedgerFlow");
  const day = useDay();
  const money = useMoney();
  const decimal = useDecimal();
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const { view, creditSuggestions } = page;
  return (
    <Records
      title={t("incomes")}
      note={t("incomesNote")}
      add={t("addIncome")}
      onAdd={onAdd}
      empty={t("noIncomes")}
      items={view.incomes.map((item) => ({ ...item, id: item.income.id }))}
    >
      {({ income, view: seen, positionOnRightsDate, ledgerEntryId }, last) => {
        const near = ledgerEntryId
          ? []
          : (creditSuggestions[income.id] ?? []).slice(0, 3);
        const differs =
          positionOnRightsDate !== null &&
          seen.basis !== null &&
          positionOnRightsDate !== seen.basis;
        const extra =
          seen.needsReview || differs || !!ledgerEntryId || near.length > 0;
        return (
          <>
            <Row
              last={last || extra}
              title={t(`income_${income.kind}`)}
              note={
                <>
                  <Note>
                    {day(income.date)} ·{" "}
                    {t(income.gross ? "grossTag" : "netTag")}
                  </Note>
                  {seen.unitValue !== null && (
                    <Note>
                      {t("incomeUnit")}: <Money inline value={seen.unitValue} />
                      {seen.basis && ` × ${decimal(seen.basis)}`}
                    </Note>
                  )}
                </>
              }
              value={<Money value={seen.total} weight="semibold" />}
              valueNote={
                <Badge
                  tone={income.status === "received" ? "success" : "neutral"}
                >
                  {t(`status_${income.status}`)}
                </Badge>
              }
              onPress={() =>
                router.push(
                  `/sheet/investments/income?assetId=${view.asset.id}&id=${income.id}` as never,
                )
              }
            />
            {extra && (
              <View
                style={{
                  paddingHorizontal: spacing[4],
                  paddingBottom: spacing[3],
                  gap: spacing[2],
                }}
              >
                {seen.needsReview && (
                  <Notice tone="danger">{t("needsReview")}</Notice>
                )}
                {differs && (
                  <Notice tone="warning">
                    {t("basisDiffers", {
                      declared: decimal(positionOnRightsDate),
                    })}
                  </Notice>
                )}
                {error && <Notice tone="danger">{flow(error)}</Notice>}
                {ledgerEntryId && (
                  <TextButton
                    title={t("linkedCredit")}
                    onPress={() =>
                      router.push(`/transactions/${ledgerEntryId}` as never)
                    }
                  />
                )}
                {near.map((credit) => (
                  <TextButton
                    key={credit.id}
                    pending={pending}
                    title={t("linkCredit", {
                      date: day(credit.date),
                      amount: money(credit.amount),
                    })}
                    onPress={() =>
                      void send(
                        `/api/investments/incomes/${income.id}`,
                        "PATCH",
                        {
                          action: "link",
                          version: income.version,
                          entryId: credit.id,
                        },
                      )
                    }
                  />
                ))}
              </View>
            )}
          </>
        );
      }}
    </Records>
  );
}

function Events({ page, onAdd }: { page: Page; onAdd: () => void }) {
  const t = useTranslations("Mobile");
  const extras = useTranslations("InvestmentsExtras");
  const flow = useTranslations("LedgerFlow");
  const locale = useLocale();
  const day = useDay();
  const { error, send } = useWrite();
  return (
    <>
      <Records
        title={extras("events")}
        note={extras("eventsNote")}
        add={extras("addEvent")}
        onAdd={onAdd}
        empty={extras("noEvents")}
        items={page.events}
      >
        {(event, last) => (
          <Row
            last={last}
            chevron={false}
            title={extras(`event_${event.type}`)}
            note={
              <>
                <Note>{day(event.date)}</Note>
                {!!event.note && <Note>{event.note}</Note>}
              </>
            }
            value={
              <Text weight="medium">
                {extras(eventEffectKey(event.factorFrom), {
                  from: formatDecimal(event.factorFrom, locale),
                  to: formatDecimal(event.factorTo, locale),
                })}
              </Text>
            }
            // An event does not change: it is deleted and recorded again.
            onPress={() =>
              Alert.alert(extras("deleteEvent"), extras("deleteEventConfirm"), [
                { text: t("close"), style: "cancel" },
                {
                  text: extras("confirmDelete"),
                  style: "destructive",
                  onPress: () =>
                    void send(
                      `/api/investments/events/${event.id}`,
                      "DELETE",
                      {},
                    ),
                },
              ])
            }
          />
        )}
      </Records>
      {error && <Notice tone="danger">{flow(error)}</Notice>}
    </>
  );
}

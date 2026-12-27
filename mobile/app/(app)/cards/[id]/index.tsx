import { useDeferredValue, useState } from "react";
import { Linking, View } from "react-native";
import {
  Stack,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useCardDetail } from "@/lib/entity-selectors";
import { useDayMonth, useRecordDay } from "@/lib/use-day-month";
import { useCardPlace } from "@/modules/cards/components/card-place";
import {
  categoryChoices,
  statementsWithContent,
} from "@/modules/cards/read-models/card-page";
import {
  categoryLines,
  invoicePage,
  searchCard,
} from "@/modules/cards/read-models/invoice-page";
import { useWrite } from "~/data/use-write";
import { Chip } from "~/entries/pieces";
import { Segmented } from "~/forms/fields";
import { offerOptions } from "~/forms/options";
import { InvoiceBlock } from "~/cards/invoice-block";
import {
  InstallmentLines,
  PlaceLine,
  PurchaseLines,
  useConfirm,
  WriteNotice,
  type CardPage,
} from "~/cards/parts";
import { InstallmentGroups, ObligationList } from "~/cards/ties";
import { appPath } from "~/navigation";
import { apiOrigin } from "~/session/api";
import { FloatingAdd } from "~/ui/floating-add";
import { barIcons } from "~/ui/bar-icons";
import { useBarSearch } from "~/ui/bar-search";
import { HeaderActions } from "~/ui/header-actions";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

export default function CardDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, retry } = useCardDetail(id);
  const t = useTranslations("Cards");
  if (!data || error || data.missing)
    return (
      <>
        <Stack.Screen options={{ title: data?.missing ? t("notFound") : "" }} />
        {error ? (
          <LoadError retry={retry} />
        ) : !data ? (
          <Loading blocks={[28, 420, 320]} />
        ) : (
          <Screen>
            <Notice tone="warning">{t("notFoundNote")}</Notice>
          </Screen>
        )}
      </>
    );
  return <Page page={data.page} />;
}

function Page({ page: data }: { page: CardPage }) {
  const { card, invoices, charges, current, categories, today } = data;
  const params = useLocalSearchParams<{
    invoice?: string;
    category?: string;
  }>();
  const asked = params.invoice || undefined;
  const chosen = params.category ?? "";
  const navigation = useNavigation();
  const router = useRouter();
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const day = useDayMonth();
  const recordDay = useRecordDay();
  const confirm = useConfirm();
  const { place } = useCardPlace()(card, { whole: true });
  const { pending, error, send } = useWrite();
  const [scopeAsked, setScope] = useState<"statement" | "all" | null>(null);
  const finder = useBarSearch(t("searchPlaceholder"), () => setScope(null));
  const search = useDeferredValue(finder.typed.trim());
  const [part, setPart] = useState<"purchases" | "installments">("purchases");

  // A category alone asks for everything the card has in it; with a statement, only for its part.
  const wholeCard = !!chosen && !asked;
  const page = invoicePage(
    {
      invoices: statementsWithContent(invoices, current),
      charges,
      current,
    },
    { cycle: asked, categoryId: wholeCard ? undefined : chosen || undefined },
    categories,
  );
  const { invoice, installments } = page;
  const choices = categoryChoices(
    { charges, categories, inStatement: wholeCard ? null : page.categoryIds },
    chosen,
    ledger("uncategorized"),
  );
  const picked = choices.find((item) => item.id === chosen);
  const lines = wholeCard
    ? categoryLines(charges, chosen, categories)
    : page.purchases;
  const go = (next: { invoice?: string; category?: string }) =>
    navigation.setParams({
      invoice: next.invoice,
      category: next.category,
    } as never);
  const month = invoice?.closing.slice(0, 7);
  const results = search
    ? searchCard({ charges, invoice, categories }, search)
    : null;
  // Nothing here but something elsewhere: the answer comes first, without another tap.
  const scope =
    scopeAsked ?? (results?.statement.lines.length ? "statement" : "all");
  const archive = (archived: boolean) =>
    void send(`/api/cards/${card.id}`, "PATCH", {
      action: "archive",
      version: card.version,
      archived,
    });

  const filter = choices.length > 0 && (
    <View style={{ flexDirection: "row", marginTop: spacing[2] }}>
      <Chip
        title={picked?.name ?? extras("allCategories")}
        on={!!picked}
        icon={{
          ios: "line.3.horizontal.decrease",
          android: "filter_list",
        }}
        accessibilityLabel={extras("categoryFilter")}
        onPress={() => {
          offerOptions({
            title: extras("categoryFilter"),
            value: picked?.id ?? "",
            options: [
              { value: "", label: extras("everyCategory") },
              ...choices.map(({ id, name }) => ({ value: id, label: name })),
            ],
            onChange: (category) =>
              go({
                category: category || undefined,
                invoice: wholeCard ? undefined : invoice?.cycle,
              }),
          });
          router.push("/sheet/options");
        }}
      />
    </View>
  );
  const purchases = lines.length ? (
    <PurchaseLines
      key={`${invoice?.cycle}-${chosen}`}
      cardId={card.id}
      cycle={wholeCard ? undefined : invoice?.cycle}
      month={wholeCard ? undefined : month}
      lines={lines}
      categories={categories}
    />
  ) : (
    <Text tone="muted-foreground" style={{ paddingVertical: spacing[3] }}>
      {extras("noCategoryPurchases")}
    </Text>
  );
  const both =
    !wholeCard &&
    installments.length > 0 &&
    (page.purchases.length > 0 || !!picked);
  const shows = both
    ? part
    : installments.length > 0
      ? "installments"
      : "purchases";
  const payments = invoice?.payments ?? [];

  const statement = invoice && (
    <Card>
      {both && (
        <View style={{ marginBottom: spacing[4] }}>
          <Segmented
            label={t("invoiceParts")}
            value={part}
            onChange={setPart}
            options={(["purchases", "installments"] as const).map((value) => ({
              value,
              label: t(`${value}Tab`),
            }))}
          />
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
        }}
      >
        <View style={{ flex: 1 }}>
          <Text size="heading" weight="semibold" accessibilityRole="header">
            {t(shows === "purchases" ? "cyclePurchases" : "cycleInstallments")}
          </Text>
          {shows === "purchases" && (
            <Text size="small" tone="muted-foreground">
              {t("cycleCount", {
                kind: lines.every(({ kind }) => kind === "purchase")
                  ? "purchases"
                  : "entries",
                count: lines.length,
                from: day(invoice.opening),
                to: day(invoice.closing),
              })}
            </Text>
          )}
        </View>
        <Money
          size="heading"
          weight="semibold"
          tone="auto"
          value={
            shows === "purchases" ? page.purchasesTotal : page.installmentsTotal
          }
          style={{ flexShrink: 0 }}
        />
      </View>
      {shows === "purchases" && filter}
      <View style={{ marginTop: spacing[2], marginBottom: -8 }}>
        {shows === "purchases" ? (
          purchases
        ) : (
          <InstallmentLines
            key={invoice.cycle}
            cardId={card.id}
            cycle={invoice.cycle}
            lines={installments}
          />
        )}
      </View>
    </Card>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: card.nickname,
          headerSearchBarOptions: finder.options,
        }}
      />
      <HeaderActions onSearch={charges.length > 0 ? finder.open : undefined}>
        <Stack.Toolbar.Menu
          icon={barIcons.more}
          iconRenderingMode="template"
          accessibilityLabel={extras("cardActions")}
        >
          <Stack.Toolbar.MenuAction
            icon="pencil"
            hidden={card.archived}
            onPress={() => router.push(appPath(`/sheet/cards/${card.id}/edit`))}
          >
            {t("edit")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="square.and.arrow.up"
            hidden={card.archived}
            onPress={() =>
              void Linking.openURL(
                `${apiOrigin}/app/imports/new?target=card&id=${card.id}`,
              )
            }
          >
            {extras("importInvoice")}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="archivebox"
            onPress={() =>
              card.archived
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
            {t(card.archived ? "restore" : "archive")}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </HeaderActions>
      <Screen>
        <PlaceLine institutionId={card.institutionId} place={place}>
          {card.archived && <Badge tone="neutral">{t("archivedOne")}</Badge>}
        </PlaceLine>
        <WriteNotice error={error} />
        {card.archived && (
          <Button
            variant="soft"
            title={t("restore")}
            pending={pending}
            onPress={() => archive(false)}
          />
        )}
        {results ? (
          <Panel title={t("searchTitle", { text: search })}>
            {results.all.lines.length > 0 && (
              <Segmented
                label={t("searchScope")}
                value={scope}
                onChange={setScope}
                options={(["statement", "all"] as const).map((value) => ({
                  value,
                  label: t(`searchIn_${value}`, {
                    count: results[value].lines.length,
                  }),
                }))}
              />
            )}
            {results[scope].lines.length > 0 ? (
              <View style={{ marginTop: spacing[2] }}>
                <PurchaseLines
                  key={`${scope}-${search}`}
                  cardId={card.id}
                  cycle={scope === "all" ? undefined : invoice?.cycle}
                  month={scope === "all" ? undefined : month}
                  lines={results[scope].lines}
                  categories={categories}
                />
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingTop: spacing[3],
                  }}
                >
                  <Text weight="semibold">{t("total")}</Text>
                  <Money
                    weight="semibold"
                    value={results[scope].total}
                    tone="auto"
                  />
                </View>
              </View>
            ) : (
              <Text
                tone="muted-foreground"
                style={{ paddingVertical: spacing[3] }}
              >
                {t(scope === "all" ? "searchNothing" : "searchNothingHere")}
              </Text>
            )}
          </Panel>
        ) : (
          <>
            {invoice && (
              <InvoiceBlock
                card={card}
                invoice={invoice}
                columns={page.columns}
                limit={data.limit}
                today={today}
                onCycle={(cycle) => go({ invoice: cycle })}
              />
            )}
            {!wholeCard && !invoice?.items.length ? (
              <EmptyState
                title={t("noInvoices")}
                note={t("noInvoicesNote")}
                action={
                  card.archived
                    ? undefined
                    : {
                        title: t("chargeAction"),
                        onPress: () =>
                          router.push(
                            appPath(`/sheet/cards/${card.id}/charge`),
                          ),
                      }
                }
              />
            ) : wholeCard ? (
              <Panel
                title={extras("categoryPurchases", {
                  count: lines.length,
                  name: picked?.name ?? "",
                })}
              >
                {filter}
                {purchases}
              </Panel>
            ) : (
              statement
            )}
            {!wholeCard && payments.length > 0 && (
              <Panel title={t("payments")}>
                <View style={{ marginBottom: -10 }}>
                  {payments.map((payment, index) => (
                    <Row
                      key={payment.entryId ?? index}
                      inset={false}
                      last={index === payments.length - 1}
                      title={recordDay(payment.date)}
                      href={
                        payment.entryId
                          ? `/app/transactions/${payment.entryId}`
                          : undefined
                      }
                      value={<Money weight="semibold" value={payment.amount} />}
                    />
                  ))}
                </View>
              </Panel>
            )}
            <ObligationList cardId={card.id} obligations={data.obligations} />
            <InstallmentGroups
              cardId={card.id}
              charges={charges}
              candidates={data.installmentCandidates}
            />
          </>
        )}
      </Screen>
      <FloatingAdd
        add={
          card.archived
            ? undefined
            : {
                label: t("chargeAction"),
                href: `/sheet/cards/${card.id}/charge`,
              }
        }
      />
    </>
  );
}

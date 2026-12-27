import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { useCardsCollection } from "@/lib/entity-selectors";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { useCardPlace } from "@/modules/cards/components/card-place";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import type {
  CardsCollectionItem,
  DueInvoice,
} from "@/modules/cards/read-models/cards";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import { appPath } from "~/navigation";
import { Timeline } from "~/ui/charts";
import { Chevron, InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Row,
  Screen,
} from "~/ui/layout";
import { MonthSwitcher } from "~/ui/month-switcher";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";
import { LimitBar } from "./parts";

const hasAmount = (value: string) => /[1-9]/.test(value);
type Collection = NonNullable<ReturnType<typeof useCardsCollection>["data"]>;

/** A card in the sheet: the whole line leads to it. */
function CardRow({
  card,
  limit,
  first,
}: Pick<CardsCollectionItem, "card" | "limit"> & { first: boolean }) {
  const colors = useColors();
  const router = useRouter();
  const { place } = useCardPlace()(card);
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.push(appPath(`/app/cards/${card.id}`))}
      style={({ pressed }) => [
        styles.card,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.divider,
        },
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      <View style={styles.head}>
        <InstitutionMark institutionId={card.institutionId} icon={CardsIcon} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="semibold" numberOfLines={2}>
            {card.nickname}
          </Text>
          <Text size="small" tone="muted-foreground" numberOfLines={1}>
            {place}
          </Text>
        </View>
        <Chevron />
      </View>
      {limit && <LimitBar limit={limit} />}
    </Pressable>
  );
}

/** What asks for money first, and the statements after it. */
function NextInvoices({ due }: Pick<Collection, "due">) {
  const t = useTranslations("Cards");
  const day = useDayMonth();
  const router = useRouter();
  const [first] = due.invoices;
  const late = !!first && first.days < 0;
  const note = ({ institutionId, state, closing }: DueInvoice) => {
    const bank = findInstitution(institutionId);
    return t("dueNote_state", {
      state,
      bank: bank ? "yes" : "no",
      name: bank ? everydayName(bank) : "",
      date: day(closing),
    });
  };
  return (
    <>
      <Text tone="muted-foreground">
        {first
          ? t(late ? "overdueFor" : "nextDueIn", { days: Math.abs(first.days) })
          : t("nothingDue")}
      </Text>
      <Money size="total" weight="semibold" value={first?.amount ?? "0.00"} />
      {late && (
        <Text weight="medium" tone="danger">
          {t("overdueSince", { date: day(first.due) })}
        </Text>
      )}
      {hasAmount(due.others) && (
        <Text>
          {t.rich(due.othersOpen ? "moreOpen" : "moreInvoices", {
            amount: () => <Money key="others" inline value={due.others} />,
          })}
        </Text>
      )}
      {due.invoices.length > 0 && (
        <View style={{ marginTop: spacing[3] }}>
          <Timeline
            items={due.invoices.map((invoice) => ({
              key: `${invoice.cardId}-${invoice.cycle}`,
              date: invoice.due,
              title: invoice.nickname,
              note: note(invoice),
              value: <Money weight="semibold" value={`-${invoice.amount}`} />,
              lead: (
                <InstitutionMark
                  size={20}
                  institutionId={invoice.institutionId}
                  icon={CardsIcon}
                />
              ),
              href: `/app/cards/${invoice.cardId}?invoice=${invoice.cycle}`,
              state:
                invoice.state === "overdue"
                  ? ("late" as const)
                  : ("plan" as const),
            }))}
          />
        </View>
      )}
      {first && first.state !== "installments" && (
        <Button
          title={t("registerPayment")}
          style={{ marginTop: spacing[3] }}
          onPress={() =>
            router.push(
              appPath(`/sheet/cards/${first.cardId}/pay?cycle=${first.cycle}`),
            )
          }
        />
      )}
    </>
  );
}

/** What was bought, what is due and what was already paid in one month. */
function MonthInCards({
  month,
  onMonth,
  collection,
}: {
  month: string;
  onMonth: (month: string) => void;
  collection: Pick<Collection, "views" | "paidInvoice" | "obligationTotal">;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const monthName = useMonthName();
  const invoiceOf = useInvoiceTitle();
  const { views, paidInvoice, obligationTotal } = collection;
  const name = monthName(month);
  const rows = [
    {
      key: "consumption",
      total: views.consumption.total,
      note: views.consumption.incomplete ? t("incomplete") : t("boughtNote"),
    },
    {
      key: "commitments",
      total: views.commitments.total,
      note: obligationTotal !== null && (
        <>
          {extras("commitmentsIncluding")}{" "}
          <Money inline value={obligationTotal} tone="auto" />
        </>
      ),
    },
    {
      key: "cash",
      total: views.cash.total,
      note: paidInvoice
        ? invoiceOf(paidInvoice.institutionId, monthName(paidInvoice.cycle))
        : views.cash.count > 1 &&
          t("paymentsCount", { count: views.cash.count }),
    },
  ] as const;
  return (
    <Card>
      <Text size="heading" weight="semibold" accessibilityRole="header">
        {t("monthInCards", {
          month: name.charAt(0).toUpperCase() + name.slice(1),
        })}
      </Text>
      <View style={{ marginTop: spacing[2] }}>
        <MonthSwitcher month={month} onChange={onMonth} />
      </View>
      <View style={{ marginBottom: -10 }}>
        {rows.map(({ key, total, note }, index) => (
          <Row
            key={key}
            inset={false}
            last={index === rows.length - 1}
            title={<Text>{t(`month_${key}`)}</Text>}
            note={
              note && (
                <Text size="small" tone="muted-foreground">
                  {note}
                </Text>
              )
            }
            value={
              <Money size="field" weight="semibold" value={total} tone="auto" />
            }
          />
        ))}
      </View>
    </Card>
  );
}

/** The cards in use, or the archived ones: what is due, what is left of each limit, the month. */
export function CardsCollection({ archived = false }: { archived?: boolean }) {
  const [month, setMonth] = useState(todayInBrazil().slice(0, 7));
  const { data, error, retry } = useCardsCollection(month);
  const t = useTranslations("Cards");
  const router = useRouter();
  if (error) return <LoadError retry={retry} />;
  if (!data) return <Loading blocks={[300, 260, 200]} />;
  const overview = data.overview.filter(
    ({ card }) => card.archived === archived,
  );
  if (overview.length === 0)
    return (
      <Screen>
        {archived ? (
          <EmptyState
            title={t("emptyArchived")}
            note={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            title={t("empty")}
            note={t("emptyNote")}
            action={{
              title: t("new"),
              onPress: () => router.push("/sheet/cards/new"),
            }}
          />
        )}
        {!archived && <ArchivedLink />}
      </Screen>
    );
  return (
    <Screen>
      {!archived && (
        <Anchor>
          <NextInvoices due={data.due} />
        </Anchor>
      )}
      <View style={{ gap: 6 }}>
        <Card flush>
          {overview.map(({ card, limit }, index) => (
            <CardRow
              key={card.id}
              card={card}
              limit={limit}
              first={index === 0}
            />
          ))}
        </Card>
        {overview.some(({ limit }) => limit) && (
          <Text
            size="small"
            tone="muted-foreground"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {t("limitEstimate")}
          </Text>
        )}
      </View>
      {!archived && (
        <MonthInCards month={month} onMonth={setMonth} collection={data} />
      )}
      {!archived && <ArchivedLink />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: spacing[4], paddingVertical: 14, gap: 12 },
  head: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
});

function ArchivedLink() {
  const extras = useTranslations("CardsExtras");
  return (
    <Card flush>
      <Row title={extras("archivedTitle")} href="/cards/archived" last />
    </Card>
  );
}

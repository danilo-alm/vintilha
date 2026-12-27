import { View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { useCardDetail } from "@/lib/entity-selectors";
import { useDayMonth, useMonthName, useRecordDay } from "@/lib/use-day-month";
import { schedule } from "@/modules/cards/domain/card";
import { cardCategoryHref } from "@/modules/cards/presentation/category-href";
import {
  chargeRefunds,
  refundablePurchases,
} from "@/modules/cards/read-models/cards";
import { chargeProgress } from "@/modules/cards/read-models/invoice-page";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";
import {
  StateSteps,
  useConfirm,
  useWholeMonth,
  WriteNotice,
  type CardCharge,
  type CardPage,
} from "~/cards/parts";
import { InstallmentAction } from "~/cards/ties";
import { useWrite } from "~/data/use-write";
import { PayeeCard } from "~/entries/payee-parts";
import { FactRow, labelMark } from "~/entries/pieces";
import { appPath } from "~/navigation";
import { barIcons } from "~/ui/bar-icons";
import { StateDot } from "~/ui/charts";
import { HeaderActions } from "~/ui/header-actions";
import { InstitutionMark } from "~/ui/icon";
import {
  Badge,
  Button,
  Card,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";

export default function ChargeDetail() {
  const { id, chargeId } = useLocalSearchParams<{
    id: string;
    chargeId: string;
  }>();
  const { data, error, retry } = useCardDetail(id);
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const page = data && !data.missing ? data.page : null;
  const charge = page?.charges.find((item) => item.id === chargeId);
  if (page && charge) return <Page page={page} charge={charge} />;
  const title = !data
    ? ""
    : data.missing
      ? t("notFound")
      : extras("chargeNotFoundTitle");
  return (
    <>
      <Stack.Screen options={{ title }} />
      {error ? (
        <LoadError retry={retry} />
      ) : !data ? (
        <Loading blocks={[360, 160]} />
      ) : (
        <Screen>
          <Notice tone="warning">
            {data.missing ? t("notFoundNote") : extras("chargeNotFound")}
          </Notice>
        </Screen>
      )}
    </>
  );
}

const noon = (date: string) => new Date(`${date}T12:00:00Z`);

/** One purchase, fee or refund: what it cost, when it is paid and what is tied to it. */
function Page({ page, charge }: { page: CardPage; charge: CardCharge }) {
  const { card, charges, invoices, today, categories } = page;
  const { id } = card;
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const format = useFormatter();
  const day = useRecordDay();
  const dayMonth = useDayMonth();
  const monthName = useMonthName();
  const whole = useWholeMonth();
  const money = useMoney();
  const router = useRouter();
  const confirm = useConfirm();
  const { pending, error, send } = useWrite();

  const refund = charge.kind === "refund";
  const refunds = charges.filter((item) => item.refundOf === charge.id);
  const { refunded, remaining } = chargeRefunds(charges, charge);
  const origin = charges.find((item) => item.id === charge.refundOf);
  const siblings = charge.planGroupId
    ? charges.filter(
        (item) =>
          item.planGroupId === charge.planGroupId && item.id !== charge.id,
      )
    : [];
  // After a group is undone, or while it is in doubt, the way to associate is here.
  const candidate = page.installmentCandidates.find(({ chargeIds }) =>
    chargeIds.includes(charge.id),
  );
  const refundable =
    !card.archived &&
    refundablePurchases(charges, day).some((item) => item.id === charge.id);
  const category = categories.find((item) => item.id === charge.categoryId);
  const items = schedule(charge);
  const progress = chargeProgress(items, invoices);
  const plan = items.length > 1;
  const late = !!progress.due && progress.due < today;
  const capital = (text: string) =>
    text.charAt(0).toUpperCase() + text.slice(1);
  const longDay = (date: string) =>
    format.dateTime(noon(date), {
      day: "numeric",
      month: "long",
      ...(date.startsWith(today.slice(0, 4)) ||
      date.slice(0, 4) === String(Number(today.slice(0, 4)) + 1)
        ? {}
        : { year: "numeric" }),
      timeZone: "UTC",
    });
  const chargeHref = (other: string) => `/app/cards/${id}/charges/${other}`;
  const edit = () =>
    router.push(appPath(`/sheet/cards/${id}/charges/${charge.id}/edit`));
  const refundIt = () =>
    router.push(appPath(`/sheet/cards/${id}/charge?refundOf=${charge.id}`));
  const remove = () =>
    confirm(
      extras("deleteCharge"),
      extras("deleteChargeNote"),
      extras("deleteShort"),
      async () => {
        const done = await send(
          `/api/cards/${id}/charges/${charge.id}`,
          "DELETE",
          { version: charge.version },
        );
        if (done) router.back();
      },
    );

  const facts = [
    {
      key: "card",
      label: t("cardLine"),
      value: card.nickname,
      lead: (
        <InstitutionMark
          institutionId={card.institutionId}
          icon={CardsIcon}
          size={22}
        />
      ),
      href: `/app/cards/${id}`,
    },
    ...(category || charge.kind === "purchase"
      ? [
          {
            key: "category",
            label: extras("categoryLabel"),
            value: category?.name ?? ledger("uncategorized"),
            lead: labelMark(category),
            tone: category ? undefined : ("warning" as const),
            href: category && cardCategoryHref(id, category.id),
          },
        ]
      : []),
    ...(charge.merchant
      ? [
          {
            key: "where",
            label: t("where"),
            value: charge.merchant,
            // A payee is made of purchases: a fee or a refund has no page there.
            href:
              charge.kind === "purchase"
                ? payeeHref(charge.merchant)
                : undefined,
          },
        ]
      : []),
    ...(refund
      ? [
          {
            key: "origin",
            label: t("refundOf"),
            value: origin?.description ?? extras("refundUnlinked"),
            tone: origin ? undefined : ("warning" as const),
            href: origin && chargeHref(origin.id),
          },
        ]
      : []),
    ...(refunds.length > 0
      ? [
          {
            key: "refunded",
            label: extras("refundedLabel"),
            value: money(refunded, "BRL"),
          },
          {
            key: "net",
            label: extras("netLabel"),
            value: money(remaining, "BRL"),
          },
        ]
      : []),
  ];

  return (
    <>
      <Stack.Screen
        options={{ title: charge.description || t(`kind_${charge.kind}`) }}
      />
      <HeaderActions>
        {refunds.length === 0 && (
          <Stack.Toolbar.Button
            icon={barIcons.remove}
            iconRenderingMode="template"
            accessibilityLabel={extras("deleteAction")}
            disabled={pending}
            onPress={remove}
          />
        )}
      </HeaderActions>
      <Screen>
        <WriteNotice error={error} />
        <Card>
          <Text tone="muted-foreground">
            {t("chargeOn", {
              kind: t(`kind_${charge.kind}`),
              weekend: String([0, 6].includes(noon(charge.date).getUTCDay())),
              date: format
                .dateTime(noon(charge.date), {
                  dateStyle: "full",
                  timeZone: "UTC",
                })
                .replace("-feira", ""),
            })}
          </Text>
          <Money size="total" weight="semibold" value={charge.amount} />
          {plan ? (
            <View style={{ marginTop: spacing[3], gap: spacing[2] }}>
              <StateSteps
                size={10}
                // All paid: the last one is behind too.
                current={progress.current ?? items.length + 1}
                count={items.length}
              />
              <Text>
                {progress.current === null
                  ? t("planPaid", { of: items.length })
                  : t.rich(refunds.length ? "planNow" : "planLeft", {
                      number: progress.current,
                      of: items.length,
                      amount: () => (
                        <Money key="amount" inline value={progress.amount} />
                      ),
                      left: () => (
                        <Money key="left" inline value={progress.after} />
                      ),
                      last: String(progress.current === items.length),
                    })}
              </Text>
            </View>
          ) : (
            <View
              style={{
                marginTop: spacing[2],
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <StateDot
                state={
                  progress.current === null ? "done" : late ? "late" : "plan"
                }
              />
              <Text tone="muted-foreground" style={{ flex: 1 }}>
                {t("paidWith", {
                  state: refund
                    ? "refund"
                    : progress.current === null
                      ? "paid"
                      : !progress.due
                        ? "unknown"
                        : late
                          ? "late"
                          : "waiting",
                  date: progress.due ? longDay(progress.due) : "",
                  month: monthName(items[0]?.cycle ?? charge.firstCycle),
                })}
              </Text>
            </View>
          )}
          {charge.installmentNumber !== null && (
            <Text
              size="small"
              tone="muted-foreground"
              style={{ marginTop: spacing[2] }}
            >
              {extras("chargeIsolated", {
                number: charge.installmentNumber,
                of: charge.installments,
              })}
              . {extras("chargeIsolatedNote")}
            </Text>
          )}
          <View
            style={{ marginTop: spacing[3], marginHorizontal: -spacing[4] }}
          >
            {facts.map(({ key, ...fact }, index) => (
              <FactRow key={key} {...fact} last={index === facts.length - 1} />
            ))}
          </View>
          <View
            style={{
              marginTop: spacing[3],
              flexDirection: "row",
              gap: spacing[2],
            }}
          >
            <Button
              variant="soft"
              title={t("editShort")}
              onPress={edit}
              style={{ flex: 1, paddingHorizontal: spacing[2] }}
            />
            {refundable && (
              <Button
                variant="soft"
                title={extras("refundAction")}
                onPress={refundIt}
                style={{ flex: 1.6, paddingHorizontal: spacing[2] }}
              />
            )}
          </View>
        </Card>
        <Panel title={extras(plan ? "inEachInvoice" : "inInvoice")}>
          <View style={{ marginBottom: -10 }}>
            {progress.items.map((item, index) => {
              const previous = progress.items[index - 1]?.cycle;
              // The year only where it changes, or in the first one when it is another year.
              const year = item.cycle.slice(0, 4);
              const newYear = year !== (previous ?? today).slice(0, 4);
              return (
                <Row
                  key={item.number}
                  inset={false}
                  last={index === progress.items.length - 1}
                  href={`/app/cards/${id}?invoice=${item.cycle}`}
                  lead={
                    <View style={{ width: 12, alignItems: "center" }}>
                      <StateDot
                        size={item.state === "today" && plan ? 12 : 10}
                        state={
                          plan
                            ? item.state
                            : item.state === "done"
                              ? "done"
                              : "plan"
                        }
                      />
                    </View>
                  }
                  title={
                    plan
                      ? newYear
                        ? t("shortMonthYear", {
                            month: monthName(item.cycle, "short"),
                            year,
                          })
                        : monthName(item.cycle, "short")
                      : capital(whole(item.cycle))
                  }
                  note={
                    plan
                      ? item.status && item.status !== "future"
                        ? t(`status_${item.status}`)
                        : undefined
                      : item.status && item.due
                        ? t("statusDue", {
                            status: t(`status_${item.status}`),
                            late: String(item.due < today),
                            date: dayMonth(item.due),
                          })
                        : undefined
                  }
                  value={<Money weight="semibold" value={item.amount} />}
                />
              );
            })}
          </View>
          {candidate && (
            <View style={{ marginTop: spacing[5], gap: spacing[2] }}>
              <Text size="small" tone="muted-foreground">
                {extras("installmentKnown", {
                  list: format.list(candidate.numbers.map(String)),
                  of: candidate.of,
                })}
              </Text>
              <InstallmentAction cardId={id} chargeIds={candidate.chargeIds} />
            </View>
          )}
        </Panel>
        {refunds.length > 0 && (
          <Panel title={extras("chargeRefunds")}>
            {refunds.map((item) => (
              <Row
                key={item.id}
                inset={false}
                href={chargeHref(item.id)}
                title={item.description}
                note={day(item.date)}
                value={<Money weight="semibold" value={item.amount} />}
              />
            ))}
            <Text
              size="small"
              tone="muted-foreground"
              style={{ marginTop: spacing[3] }}
            >
              {extras("deleteBlockedByRefunds")}
            </Text>
          </Panel>
        )}
        {siblings.length > 0 && (
          <Panel title={extras("chargeSiblings")}>
            <Badge tone="neutral">
              {extras(
                charge.planLink === "inferred"
                  ? "installmentAutomatic"
                  : "installmentLinked",
              )}
            </Badge>
            {siblings.map((item) => (
              <Row
                key={item.id}
                inset={false}
                href={chargeHref(item.id)}
                title={capital(whole(item.firstCycle))}
                note={t("installmentOf", {
                  number: item.installmentNumber ?? 1,
                  of: item.installments,
                })}
                value={<Money weight="semibold" value={item.amount} />}
              />
            ))}
            <Text
              size="small"
              tone="muted-foreground"
              style={{ marginVertical: spacing[2] }}
            >
              {extras(
                charge.planLink === "inferred"
                  ? "chargeSiblingsInferred"
                  : "chargeSiblingsNote",
              )}
            </Text>
            <InstallmentAction cardId={id} groupId={charge.planGroupId!} />
          </Panel>
        )}
        {charge.kind === "purchase" && (
          <PayeeCard
            name={charge.merchant || charge.description}
            except={[charge.id, ...siblings.map((item) => item.id)]}
          />
        )}
      </Screen>
    </>
  );
}

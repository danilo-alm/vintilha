import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { addMonths } from "@/modules/cards/domain/card";
import { installmentGroupsOf } from "@/modules/cards/read-models/card-page";
import { useWrite } from "~/data/use-write";
import { Badge, Button, Card, gap, Row } from "~/ui/layout";
import { Money, Text } from "~/ui/text";
import { useConfirm, useWholeMonth, WriteNotice, type CardPage } from "./parts";

function SectionTitle({ title, note }: { title: string; note: string }) {
  return (
    <View style={{ paddingHorizontal: spacing[1], gap: 2 }}>
      <Text size="heading" weight="semibold" accessibilityRole="header">
        {title}
      </Text>
      <Text size="small" tone="muted-foreground">
        {note}
      </Text>
    </View>
  );
}

/** Financed statements and revolving credit: debts of the card, kept apart from its purchases. */
export function ObligationList({
  cardId,
  obligations,
}: {
  cardId: string;
  obligations: CardPage["obligations"];
}) {
  const t = useTranslations("CardsExtras");
  if (obligations.length === 0) return null;
  return (
    <View style={{ gap, marginTop: spacing[2] }}>
      <SectionTitle title={t("obligationsTitle")} note={t("obligationsNote")} />
      {obligations.map((item) => (
        <ObligationCard key={item.id} cardId={cardId} item={item} />
      ))}
    </View>
  );
}

function ObligationCard({
  cardId,
  item,
}: {
  cardId: string;
  item: CardPage["obligations"][number];
}) {
  const t = useTranslations("CardsExtras");
  const cards = useTranslations("Cards");
  const whole = useWholeMonth();
  const confirm = useConfirm();
  const { pending, error, send } = useWrite();
  const month = (cycle: string) => whole(cycle, "short");
  const revolving = item.type === "revolving";
  const figures = [
    [t("summaryFinanced"), item.financedAmount],
    [
      t(revolving ? "obligationCharged" : "obligationInstallment"),
      item.installmentAmount,
    ],
    [t("charges"), item.charges],
  ] as const;
  return (
    <Card style={{ gap: spacing[2] }}>
      <View style={styles.title}>
        <Text weight="semibold" style={{ flexShrink: 1 }}>
          {item.note || cards(`kind_${item.type}`)}
        </Text>
        {!!item.note && (
          <Badge tone={revolving ? "warning" : "info"}>
            {cards(`kind_${item.type}`)}
          </Badge>
        )}
      </View>
      <Text size="small" tone="muted-foreground">
        {t("obligationOrigin", { month: month(item.cycle) })}
        {", "}
        {revolving
          ? t("obligationBackOne", { month: month(item.firstCycle) })
          : t("obligationBackMany", {
              count: item.installments,
              from: month(item.firstCycle),
              to: month(addMonths(item.firstCycle, item.installments - 1)),
            })}
      </Text>
      {figures.map(([label, value]) => (
        <View key={label} style={styles.figure}>
          <Text tone="muted-foreground">{label}</Text>
          <Money weight="semibold" value={value} tone="auto" />
        </View>
      ))}
      <Text size="small" tone="muted-foreground">
        {t("informedShort")}
      </Text>
      <WriteNotice error={error} />
      <Button
        variant="ghost"
        title={t("obligationRemove")}
        pending={pending}
        onPress={() =>
          confirm(
            t("obligationRemoveTitle"),
            t("obligationRemoveNote", { month: month(item.cycle) }),
            t("obligationRemove"),
            () =>
              void send(
                `/api/cards/${cardId}/obligations/${item.id}`,
                "DELETE",
                {},
              ),
          )
        }
      />
    </Card>
  );
}

/** Associates installments known one by one, or undoes the link. */
export function InstallmentAction({
  cardId,
  chargeIds,
  groupId,
}: {
  cardId: string;
  chargeIds?: string[];
  groupId?: string;
}) {
  const t = useTranslations("CardsExtras");
  const { pending, error, send } = useWrite();
  return (
    <View style={{ gap: spacing[2] }}>
      <WriteNotice error={error} />
      <Button
        variant={groupId ? "ghost" : "soft"}
        title={t(groupId ? "installmentUnlink" : "installmentLink")}
        pending={pending}
        onPress={() =>
          void (groupId
            ? send(`/api/cards/${cardId}/installments/${groupId}`, "DELETE", {})
            : send(`/api/cards/${cardId}/installments`, "POST", { chargeIds }))
        }
      />
    </View>
  );
}

type Groups = ReturnType<
  typeof installmentGroupsOf<CardPage["charges"][number]>
>["offered"];

/**
 * Isolated installments that may be one purchase and wait for an answer, then the ones already
 * associated, behind a button.
 */
export function InstallmentGroups({
  cardId,
  charges,
  candidates,
}: {
  cardId: string;
  charges: CardPage["charges"];
  candidates: CardPage["installmentCandidates"];
}) {
  const t = useTranslations("CardsExtras");
  const [open, setOpen] = useState(false);
  const { offered, known } = installmentGroupsOf(charges, candidates);
  if (offered.length + known.length === 0) return null;
  return (
    <View style={{ gap, marginTop: spacing[2] }}>
      <SectionTitle
        title={t("installmentsTitle")}
        note={t("installmentsNote")}
      />
      <GroupCards cardId={cardId} groups={offered} />
      {known.length > 0 && !open && (
        <Card flush>
          <Row
            last
            title={
              <Text weight="medium">
                {t("installmentGroups", { count: known.length })}
              </Text>
            }
            onPress={() => setOpen(true)}
          />
        </Card>
      )}
      {open && <GroupCards cardId={cardId} groups={known} />}
    </View>
  );
}

function GroupCards({ cardId, groups }: { cardId: string; groups: Groups }) {
  const t = useTranslations("CardsExtras");
  const format = useFormatter();
  const month = useWholeMonth();
  return groups.map(
    ({ key, groupId, chargeIds, members, of, missing, link }) => (
      <Card key={key} style={{ gap: 4 }}>
        <View style={styles.title}>
          <Text weight="semibold" style={{ flexShrink: 1 }}>
            {members[0]?.merchant || members[0]?.description}
          </Text>
          <Badge tone={groupId ? "neutral" : "warning"}>
            {t(`installment${link}`)}
          </Badge>
        </View>
        <Text size="small" tone="muted-foreground">
          {t("installmentKnown", {
            list: format.list(
              members.map((item) => String(item.installmentNumber)),
            ),
            of,
          })}
        </Text>
        {members.map((item, index) => (
          <Row
            key={item.id}
            inset={false}
            last={index === members.length - 1}
            href={`/app/cards/${cardId}/charges/${item.id}`}
            title={`${item.installmentNumber}/${item.installments}`}
            note={t("installmentInvoice", {
              month: month(item.firstCycle, "short"),
            })}
            value={<Money weight="semibold" value={item.amount} />}
          />
        ))}
        {missing > 0 && (
          <Text size="small" tone="muted-foreground">
            {t("installmentMissing", { count: missing })}
          </Text>
        )}
        <InstallmentAction
          cardId={cardId}
          chargeIds={chargeIds}
          groupId={groupId}
        />
      </Card>
    ),
  );
}

const styles = StyleSheet.create({
  title: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 8,
    rowGap: 4,
  },
  figure: {
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[3],
  },
});

import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import type { useCardDetail } from "@/lib/entity-selectors";
import type { MutationFailure } from "@/lib/private-write";
import {
  useInstallmentNote,
  useInvoiceLineText,
} from "@/modules/cards/components/invoice-line-text";
import type { CardsCollectionItem } from "@/modules/cards/read-models/cards";
import type { InvoiceLine } from "@/modules/cards/read-models/invoice-page";
import { appPath } from "~/navigation";
import { ShareBar, StateDot } from "~/ui/charts";
import { InstitutionMark, LabelIcon } from "~/ui/icon";
import { Button, Notice } from "~/ui/layout";
import { useColors, usePreferences } from "~/ui/preferences";
import { Money, Text, useMasked } from "~/ui/text";

type Detail = NonNullable<ReturnType<typeof useCardDetail>["data"]>;
/** What the page of a card reads. */
export type CardPage = Extract<Detail, { page: unknown }>["page"];
export type CardCharge = CardPage["charges"][number];

/** A write that did not go through, near the action that asked for it. */
export function WriteNotice({ error }: { error: MutationFailure | null }) {
  const flow = useTranslations("LedgerFlow");
  return error ? <Notice tone="danger">{flow(error)}</Notice> : null;
}

/** "novembro de 2026", for a statement of any age. */
export function useWholeMonth() {
  const format = useFormatter();
  return (cycle: string, month: "long" | "short" = "long") =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month,
      year: "numeric",
      timeZone: "UTC",
    });
}

/** The limit in one bar: what is taken, with what is left and the whole under it. */
export function LimitBar({
  limit,
  estimate = false,
}: {
  limit: Pick<
    NonNullable<CardsCollectionItem["limit"]>,
    "available" | "limit" | "usedShare"
  >;
  /** Writes that it is an estimate, and how much is taken. */
  estimate?: boolean;
}) {
  const t = useTranslations("Cards");
  const masked = useMasked();
  return (
    <View style={{ gap: 6 }}>
      <ShareBar
        parts={[
          {
            key: "used",
            share: limit.usedShare,
            tone: limit.usedShare >= 90 ? "danger" : "trail",
          },
        ]}
      />
      <View style={styles.limit}>
        <Text size="small" weight="medium">
          {t.rich("limitLeft", {
            amount: () => (
              <Money key="left" inline value={limit.available} tone="auto" />
            ),
          })}
        </Text>
        <Text size="small" tone="muted-foreground">
          {t.rich("limitWhole", {
            amount: () => <Money key="whole" inline value={limit.limit} />,
          })}
        </Text>
      </View>
      {estimate && (
        <Text size="small" tone="muted-foreground">
          {t.rich("limitEstimated", {
            share: () => masked(`${Math.round(limit.usedShare)}%`),
          })}
        </Text>
      )}
    </View>
  );
}

/** Installments in a row: how many are behind, which one is now, how many are to come. */
export function StateSteps({
  current,
  count,
  size = 8,
}: {
  current: number;
  count: number;
  size?: 8 | 10 | 12;
}) {
  const colors = useColors();
  // Too many to tell apart become one bar.
  if (count > 24)
    return (
      <ShareBar
        parts={[
          {
            key: "done",
            share: Math.min(100, (current / count) * 100),
            tone: "trail",
          },
        ]}
      />
    );
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        flexDirection: "row",
        alignItems: "center",
        maxWidth: count * 34,
      }}
    >
      {Array.from({ length: count }, (_, index) => {
        const number = index + 1;
        return (
          <View
            key={number}
            style={[styles.step, index > 0 && { flex: 1, minWidth: 0 }]}
          >
            {index > 0 && (
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    index < current ? colors.trail : colors.track,
                }}
              />
            )}
            <StateDot
              size={size}
              state={
                number === current
                  ? "today"
                  : number < current
                    ? "done"
                    : "plan"
              }
            />
          </View>
        );
      })}
    </View>
  );
}

const lineHref = (cardId: string, line: InvoiceLine, cycle?: string) =>
  appPath(
    `/app/cards/${cardId}/charges/${line.chargeId}${cycle ? `?invoice=${cycle}` : ""}`,
  );

const step = 30;
/** A long list in steps; totals and search always use every line. */
function useSteps<T>(items: readonly T[]) {
  const [count, setCount] = useState(step);
  return {
    shown: items.slice(0, count),
    left: Math.max(0, items.length - count),
    show: () => setCount(count + step),
  };
}

/** What was bought, by day, the day written once in the margin, as in the list of movements. */
export function PurchaseLines({
  cardId,
  cycle,
  month,
  lines,
  categories,
}: {
  cardId: string;
  cycle?: string;
  /** The month already named above: its days show the weekday, and the others show their month. */
  month?: string;
  lines: readonly InvoiceLine[];
  categories: CardPage["categories"];
}) {
  const textOf = useInvoiceLineText(categories);
  const x = useTranslations("LedgerExtras");
  const format = useFormatter();
  const colors = useColors();
  const router = useRouter();
  const { hidden } = usePreferences();
  const today = todayInBrazil();
  const { shown, left, show } = useSteps(lines);
  const part = (date: string, options: Record<string, string>) =>
    format
      .dateTime(new Date(`${date}T12:00:00Z`), { ...options, timeZone: "UTC" })
      .replace(".", "");
  return (
    <View>
      {shown.map((line, index) => {
        const opens = index === 0 || shown[index - 1]?.date !== line.date;
        const { name, missing, icon, classification, credit, notes } =
          textOf(line);
        const note = [...notes, missing && classification]
          .filter(Boolean)
          .join(", ");
        return (
          <Pressable
            key={line.key}
            accessible
            // A debt of the card has no purchase behind it: it is on this same page.
            disabled={line.obligation}
            accessibilityRole={line.obligation ? undefined : "link"}
            onPress={() => router.push(lineHref(cardId, line, cycle))}
            style={({ pressed }) => [
              styles.purchase,
              pressed && { backgroundColor: colors.subtle },
            ]}
          >
            <View style={styles.date}>
              {opens && line.date && (
                <>
                  <Text size="heading" weight="semibold">
                    {String(Number(line.date.slice(8)))}
                  </Text>
                  <Text size="caption" tone="muted-foreground">
                    {line.date.slice(0, 7) === month
                      ? part(line.date, { weekday: "short" })
                      : `${part(line.date, { month: "short" })}${line.date.slice(0, 4) !== (month ?? today).slice(0, 4) ? ` ${line.date.slice(2, 4)}` : ""}`}
                  </Text>
                </>
              )}
            </View>
            <View
              style={[
                styles.body,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.divider,
                },
              ]}
            >
              <LabelIcon
                icon={icon}
                size={20}
                tone={missing ? "warning" : "muted-foreground"}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="medium" numberOfLines={2}>
                  {name}
                </Text>
                {!!note && (
                  <Text
                    size="small"
                    weight={missing ? "medium" : "regular"}
                    tone={missing ? "warning" : "muted-foreground"}
                  >
                    {note}
                  </Text>
                )}
              </View>
              <Money
                weight="semibold"
                value={line.value}
                signed
                tone={credit && !hidden ? "success" : undefined}
                style={{ flexShrink: 0 }}
              />
            </View>
          </Pressable>
        );
      })}
      {left > 0 && (
        <Button
          variant="ghost"
          title={x("showMore", { count: left })}
          onPress={show}
        />
      )}
    </View>
  );
}

/** Older purchases still being paid: which installment this one is, and how many remain. */
export function InstallmentLines({
  cardId,
  cycle,
  lines,
}: {
  cardId: string;
  cycle: string;
  lines: readonly InvoiceLine[];
}) {
  const t = useTranslations("Cards");
  const x = useTranslations("LedgerExtras");
  const noteOf = useInstallmentNote();
  const colors = useColors();
  const router = useRouter();
  const { shown, left, show } = useSteps(lines);
  return (
    <View>
      {shown.map((line, index) => (
        <Pressable
          key={line.key}
          accessible
          accessibilityRole="link"
          onPress={() => router.push(lineHref(cardId, line, cycle))}
          style={({ pressed }) => [
            styles.installment,
            index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.divider,
            },
            pressed && { backgroundColor: colors.subtle },
          ]}
        >
          <View style={{ flexDirection: "row", gap: spacing[3] }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="medium" numberOfLines={2}>
                {line.description || t(`kind_${line.kind}`)}
              </Text>
              <Text size="small" tone="muted-foreground">
                {noteOf(line)}
              </Text>
            </View>
            <Money
              weight="semibold"
              value={line.value}
              signed
              style={{ flexShrink: 0 }}
            />
          </View>
          <StateSteps current={line.number} count={line.of} />
        </Pressable>
      ))}
      {left > 0 && (
        <Button
          variant="ghost"
          title={x("showMore", { count: left })}
          onPress={show}
        />
      )}
    </View>
  );
}

/** The bank's logo beside where the card belongs. */
export function PlaceLine({
  institutionId,
  place,
  children,
}: {
  institutionId: string | null;
  place: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.place}>
      <InstitutionMark
        institutionId={institutionId}
        icon={CardsIcon}
        size={24}
      />
      <Text tone="muted-foreground" style={{ flexShrink: 1 }}>
        {place}
      </Text>
      {children}
    </View>
  );
}

/** The system's question before something changes that is not simply undone. */
export function useConfirm() {
  const t = useTranslations("LedgerFlow");
  return (
    title: string,
    note: string | undefined,
    action: string,
    run: () => void,
    destructive = true,
  ) =>
    Alert.alert(title, note, [
      { text: t("cancel"), style: "cancel" },
      {
        text: action,
        style: destructive ? "destructive" : "default",
        onPress: run,
      },
    ]);
}

const styles = StyleSheet.create({
  limit: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: spacing[3],
  },
  step: { flexDirection: "row", alignItems: "center" },
  purchase: { flexDirection: "row" },
  date: { width: 42, paddingTop: 9 },
  body: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
  installment: { paddingVertical: 12, gap: 10 },
  place: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 },
});

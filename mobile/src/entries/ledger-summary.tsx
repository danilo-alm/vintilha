import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { radii, spacing } from "@/design/tokens";
import type { useLedgerResult } from "@/lib/entity-selectors";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import type { Label } from "@/modules/transactions/domain/ledger";
import { shareOfLargest } from "@/modules/transactions/domain/shares";
import { ShareBar } from "~/ui/charts";
import { Chevron, Icon } from "~/ui/icon";
import { Anchor, Card, Panel } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { SumTotal } from "~/ui/sum";
import { Money, Text } from "~/ui/text";
import { labelMark } from "./pieces";

type Result = Extract<
  NonNullable<ReturnType<typeof useLedgerResult>["data"]>,
  { invalid: false }
>["result"];
const isZero = (value: string | undefined) =>
  value === undefined || /^-?0+(\.0+)?$/.test(value);

function Line({
  label,
  value,
  sign,
  tone,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  value: string | null;
  sign?: "plus" | "minus";
  tone?: "success" | "muted-foreground";
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityHint={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && { opacity: 0.6 }]}
    >
      <Text style={{ flex: 1 }}>{label}</Text>
      <Money
        size="field"
        weight="semibold"
        value={value}
        sign={isZero(value ?? undefined) ? undefined : sign}
        tone={tone}
        style={{ flexShrink: 1 }}
      />
      {onPress && <Chevron />}
    </Pressable>
  );
}

function OnCards({ value }: { value: string }) {
  const l = useTranslations("Ledger");
  const colors = useColors();
  const router = useRouter();
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.push("/cards")}
      style={({ pressed }) => [
        styles.cards,
        { backgroundColor: colors.subtle },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Icon as={CardsIcon} />
      <Text style={{ flex: 1 }}>
        {l.rich("onCards", {
          amount: () => <Money key="amount" inline value={value} />,
        })}
      </Text>
      <Chevron />
    </Pressable>
  );
}

/** What came in, what went out and what was left. Purchases on the cards are said apart. */
export function LedgerSummary({
  result,
  onCards,
  onNarrow,
}: {
  result: Result;
  /** Bought on the cards in the same month; null when the filters leave them out. */
  onCards: string | null;
  /** Leaves on the list only the records behind the value. */
  onNarrow: (kind: "income" | "expense") => void;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const { totals, filters } = result;
  const narrow = (kind: "income" | "expense") =>
    filters.kind === kind ? undefined : () => onNarrow(kind);
  return (
    <Anchor style={{ paddingVertical: 10 }}>
      <Line
        label={l("in")}
        value={totals?.income ?? null}
        sign="plus"
        tone={isZero(totals?.income) ? undefined : "success"}
        onPress={narrow("income")}
        accessibilityLabel={t("evidenceOf", { label: t("income") })}
      />
      <Line
        label={l("out")}
        value={totals?.expense ?? null}
        sign="minus"
        onPress={narrow("expense")}
        accessibilityLabel={t("evidenceOf", { label: t("expenseTotal") })}
      />
      <SumTotal label={l("result")} value={totals?.result ?? null} />
      {onCards !== null && !isZero(onCards) && <OnCards value={onCards} />}
    </Anchor>
  );
}

/** What moved the accounts without being earned or spent, and how much they changed in all. */
export function LedgerOutside({ result }: { result: Result }) {
  const l = useTranslations("Ledger");
  const { totals } = result;
  if (!totals) return null;
  const lines = (["cardPayment", "transferOut", "transferIn"] as const).filter(
    (key) => !isZero(totals[key]),
  );
  if (!lines.length) return null;
  return (
    <Card>
      <Text size="small" tone="muted-foreground">
        {l("outside")}
      </Text>
      {lines.map((key) => (
        <Line
          key={key}
          label={l(key)}
          value={totals[key]}
          sign={key === "transferIn" ? "plus" : "minus"}
          tone="muted-foreground"
        />
      ))}
      <SumTotal label={l("cashMovement")} value={totals.cashMovement} />
    </Card>
  );
}

/** Rows of a ranking under the list; the reports have the rest. */
const shown = 6;

/** Where the money of the accounts went; each category narrows the list to it. */
export function LedgerCategories({
  result,
  labels,
  onNarrow,
}: {
  result: Result;
  labels: ReadonlyMap<string, Label>;
  onNarrow: (categoryId: string) => void;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const categories = result.charts.categories.slice(0, shown);
  if (categories.length < 2) return null;
  const share = shareOfLargest(categories);
  return (
    <Panel title={l("byCategory")}>
      {categories.map(({ categoryId, name, amount }) => (
        <Pressable
          key={categoryId ?? ""}
          accessible
          accessibilityRole="button"
          onPress={() => onNarrow(categoryId ?? uncategorizedCategory)}
          style={({ pressed }) => [
            styles.category,
            pressed && { opacity: 0.6 },
          ]}
        >
          <View style={styles.name}>
            {labelMark(labels.get(categoryId ?? ""))}
            <Text numberOfLines={1} style={{ flex: 1 }}>
              {name ?? t("uncategorized")}
            </Text>
            <Money weight="semibold" value={amount} />
          </View>
          <ShareBar
            size="sm"
            parts={[{ key: "out", share: share(amount), tone: "trail" }]}
          />
        </Pressable>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  cards: {
    marginTop: 10,
    marginBottom: 6,
    minHeight: 44,
    paddingHorizontal: spacing[3],
    paddingVertical: 10,
    borderRadius: radii.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  category: { paddingVertical: 8, gap: 6 },
  name: { flexDirection: "row", alignItems: "center", gap: 10 },
});

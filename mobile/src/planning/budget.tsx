import type { ComponentProps } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import type {
  BudgetMonth,
  BudgetState,
} from "@/modules/planning/domain/budget";
import { Legend, ShareBar } from "~/ui/charts";
import { Money, Text, useMasked } from "~/ui/text";

const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

/** Solid is spent, outlined is expected, the empty end is what is left; past it, red. */
export function BudgetBar({
  name,
  state,
  percent,
  shares,
  size,
  marker,
}: {
  name: string;
  state: BudgetState;
  percent: number;
  shares: { realized: number; committed: number; limit: number };
  size?: ComponentProps<typeof ShareBar>["size"];
  /** Today within the month, in percent. */
  marker?: number;
}) {
  const t = useTranslations("Planning");
  const masked = useMasked();
  return (
    <View
      accessible
      accessibilityLabel={`${t("usage", { name })}: ${masked(`${percent}%`)}`}
    >
      <ShareBar
        size={size}
        marker={state === "over" ? shares.limit : marker}
        parts={
          state === "over"
            ? [
                { key: "within", share: shares.limit, tone: "trail" },
                { key: "beyond", share: 100 - shares.limit, tone: "danger" },
              ]
            : [
                { key: "realized", share: shares.realized, tone: "trail" },
                {
                  key: "committed",
                  share: shares.committed,
                  tone: "trail",
                  planned: true,
                },
              ]
        }
      />
    </View>
  );
}

type Left = Pick<BudgetMonth, "available" | "cap" | "exceeded">;

/** What is left of a limit or how far past it, in large type, and the limit after it. */
export function BudgetLeft({ result }: { result: Left }) {
  const t = useTranslations("Planning");
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "baseline",
        columnGap: 8,
      }}
    >
      <Money
        size="title"
        weight="semibold"
        value={result.exceeded ?? result.available}
        tone={result.exceeded === null ? "auto" : "danger"}
      />
      <Text tone="muted-foreground">
        {t(result.exceeded === null ? "availableOf" : "overOf")}{" "}
        <Money inline value={result.cap} />
      </Text>
    </View>
  );
}

/** "restam R$ 119,30", "nada gasto" or "R$ 19,17 além", for a line of a list. */
export function BudgetLeftText({
  result,
}: {
  result: Pick<Left, "available" | "exceeded"> & { projected?: string };
}) {
  const t = useTranslations("Planning");
  const over = result.exceeded !== null;
  return (
    <Text
      size="small"
      weight={over ? "semibold" : "regular"}
      tone={over ? "danger" : "muted-foreground"}
      style={{ flexShrink: 0 }}
    >
      {result.projected !== undefined && isZero(result.projected)
        ? t("budgetUntouched")
        : t.rich(over ? "budgetBeyond" : "budgetRemaining", {
            amount: () => (
              <Money
                key="amount"
                inline
                value={result.exceeded ?? result.available}
              />
            ),
          })}
    </Text>
  );
}

export function BudgetParts({
  result,
}: {
  result: { realized: string; committed: string };
}) {
  const t = useTranslations("Planning");
  return (
    <Legend
      items={[
        {
          tone: "trail",
          label: (
            <>
              <Money inline value={result.realized} /> {t("part_realized")}
            </>
          ),
        },
        ...(isZero(result.committed)
          ? []
          : [
              {
                tone: "trail" as const,
                planned: true,
                label: (
                  <>
                    <Money inline value={result.committed} />{" "}
                    {t("part_committed")}
                  </>
                ),
              },
            ]),
      ]}
    />
  );
}

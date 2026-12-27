import { View } from "react-native";
import { useTranslations } from "use-intl";
import { useMonthName } from "@/lib/use-day-month";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import { StateDot, TrailChart } from "~/ui/charts";
import { Panel } from "~/ui/layout";
import { usePreferences } from "~/ui/preferences";
import { Text, useMoney } from "~/ui/text";

/** The end of each month on the trail. A month without a known value has no point: it is not zero. */
export function MonthlyPanel({
  title,
  note,
  label,
  empty,
  points,
}: {
  title: string;
  note: string;
  /** What the value is. */
  label: string;
  empty: { title: string; note: string };
  points: readonly { date: string; value: string | null; partial: boolean }[];
}) {
  const extras = useTranslations("InvestmentsExtras");
  const month = useMonthName();
  const money = useMoney();
  const detail = useReadingDetail();
  const { hidden } = usePreferences();
  const last = points.length - 1;
  const at = (index: number) => (last > 0 ? index / last : 1);
  const known = points.flatMap((point, index) =>
    point.value === null ? [] : [{ ...point, value: point.value, index }],
  );
  const partial = known.some((point) => point.partial);
  return (
    <Panel title={title} note={note}>
      {known.length === 0 ? (
        <View style={{ gap: 4, paddingVertical: 8 }}>
          <Text weight="medium">{empty.title}</Text>
          <Text tone="muted-foreground">{empty.note}</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {partial && !hidden && (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <StateDot state="plan" />
              <Text size="small" tone="muted-foreground">
                {extras("partialPoint")}
              </Text>
            </View>
          )}
          <TrailChart
            smooth
            height={180}
            label={title}
            points={known.map((point) => ({
              x: at(point.index),
              value: point.value,
              mark:
                point.index === last
                  ? "today"
                  : point.partial
                    ? "plan"
                    : "done",
              detail: detail(month(point.date), label, money(point.value)),
            }))}
            axis={points
              .map((point, index) => ({
                x: at(index),
                text: month(point.date, "short"),
              }))
              .filter((_, index) => (last - index) % 3 === 0)}
          />
        </View>
      )}
    </Panel>
  );
}

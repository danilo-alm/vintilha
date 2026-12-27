import { Pressable, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { radii, targets } from "@/design/tokens";
import { useDayMonth } from "@/lib/use-day-month";
import { addDays } from "@/modules/planning/domain/calendar";
import type { AgendaLine } from "@/modules/planning/read-models/agenda";
import { calendarWeeks } from "@/modules/planning/read-models/pages";
import { StateDot, type DotState } from "~/ui/charts";
import { Sign } from "~/ui/icon";
import { Card } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

/** Marks that fit under a number; the list below names all of them. */
const shown = 3;

/** Five weeks, each day with a mark for what is on it; the chosen one is listed under them. */
export function AgendaCalendar({
  start,
  today,
  selected,
  items,
  stateOf,
  titleOf,
  onSelect,
  onMove,
}: {
  start: string;
  today: string;
  selected: string;
  items: readonly AgendaLine[];
  stateOf: (item: AgendaLine) => DotState;
  titleOf: (date: string) => string;
  onSelect: (date: string) => void;
  onMove: (start: string) => void;
}) {
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const colors = useColors();
  const day = useDayMonth();
  const length = calendarWeeks * 7;
  const dates = Array.from({ length }, (_, index) => addDays(start, index));
  const move = (by: 1 | -1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p(by < 0 ? "weeksBefore" : "weeksAfter")}
      onPress={() => onMove(addDays(start, by * length))}
      style={({ pressed }) => [styles.arrow, pressed && { opacity: 0.5 }]}
    >
      <Sign
        name={
          by < 0
            ? { ios: "chevron.left", android: "chevron_left" }
            : { ios: "chevron.right", android: "chevron_right" }
        }
        tone="primary"
        weight="semibold"
      />
    </Pressable>
  );
  return (
    <Card style={{ paddingHorizontal: 8, paddingVertical: 8 }}>
      <View style={styles.head}>
        {move(-1)}
        <Text size="heading" weight="semibold" accessibilityRole="header">
          {p("calendarRange", {
            from: day(start),
            to: day(addDays(start, length - 1)),
          })}
        </Text>
        {move(1)}
      </View>
      <View style={styles.week}>
        {dates.slice(0, 7).map((date) => (
          <View key={date} style={[styles.day, { minHeight: 24 }]}>
            <Text size="caption" tone="muted-foreground">
              {format
                .dateTime(new Date(`${date}T12:00:00Z`), {
                  weekday: "short",
                  timeZone: "UTC",
                })
                .replace(".", "")}
            </Text>
          </View>
        ))}
      </View>
      {Array.from({ length: calendarWeeks }, (_, week) => (
        <View key={week} style={styles.week}>
          {dates.slice(week * 7, week * 7 + 7).map((date) => {
            const of = items.filter((item) => item.effectiveDate === date);
            const on = date === selected;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${titleOf(date)}, ${x("calendarDayCount", { count: of.length })}`}
                onPress={() => onSelect(date)}
                style={({ pressed }) => [
                  styles.day,
                  {
                    backgroundColor: on
                      ? colors["primary-soft"]
                      : pressed
                        ? colors.subtle
                        : "transparent",
                  },
                ]}
              >
                <Text
                  weight={on || date === today ? "semibold" : "regular"}
                  tone={
                    date === today
                      ? "today"
                      : date < today
                        ? "muted-foreground"
                        : "foreground"
                  }
                >
                  {String(Number(date.slice(8)))}
                </Text>
                <View style={styles.marks}>
                  {of.slice(0, shown).map((item, index) => (
                    <StateDot key={index} state={stateOf(item)} size={7} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  arrow: {
    width: targets.touch,
    height: targets.touch,
    alignItems: "center",
    justifyContent: "center",
  },
  week: { flexDirection: "row" },
  day: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radii.lg,
  },
  marks: { flexDirection: "row", gap: 2, height: 7 },
});

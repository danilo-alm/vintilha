import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useLocale, useTranslations } from "use-intl";
import { addMonths } from "@/modules/cards/domain/card";
import { useMonthName } from "@/lib/use-day-month";
import { targets } from "@/design/tokens";
import { Sign } from "./icon";
import { useColors } from "./preferences";
import { Text } from "./text";

/** The month that the page answers for, with one step to each side. */
export function MonthSwitcher({
  month,
  onChange,
  max,
}: {
  month: string;
  onChange: (month: string) => void;
  /** The last month one can reach. */
  max?: string;
}) {
  const locale = useLocale();
  const colors = useColors();
  const t = useTranslations("Shared");
  const monthName = useMonthName();
  const name = monthName(month);
  const step = (by: number) => {
    const next = addMonths(month, by);
    const label = t(by < 0 ? "monthPrevious" : "monthNext", {
      month: monthName(next),
    });
    const off = !!max && next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => {
          void Haptics.selectionAsync();
          onChange(next);
        }}
        style={({ pressed }) => ({
          width: targets.touch,
          height: targets.touch,
          borderRadius: targets.touch,
          alignItems: "center",
          justifyContent: "center",
          opacity: off ? 0.35 : 1,
          backgroundColor: pressed ? colors.subtle : "transparent",
        })}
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
  };
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginVertical: -4,
      }}
    >
      {step(-1)}
      <Text size="heading" weight="semibold" accessibilityLiveRegion="polite">
        {name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)}
      </Text>
      {step(1)}
    </View>
  );
}

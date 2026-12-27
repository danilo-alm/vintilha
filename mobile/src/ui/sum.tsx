import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { appPath } from "~/navigation";
import { StateDot, type DotState } from "./charts";
import { Chevron } from "./icon";
import { useColors } from "./preferences";
import { Money, Text } from "./text";

/** One part of a sum that closes, leading to where the figure comes from. */
export function SumLine({
  state,
  label,
  value,
  href,
  minus = false,
}: {
  state: DotState;
  label: string;
  value: string | null;
  href?: string;
  minus?: boolean;
}) {
  const router = useRouter();
  return (
    <Pressable
      disabled={!href}
      accessible
      accessibilityRole={href ? "link" : undefined}
      onPress={() => href && router.push(appPath(href))}
      style={({ pressed }) => [styles.line, pressed && { opacity: 0.6 }]}
    >
      <StateDot state={state} />
      <Text style={{ flex: 1 }} numberOfLines={2}>
        {label}
      </Text>
      <Money
        weight="semibold"
        value={value}
        sign={minus ? "minus" : undefined}
        tone={minus ? undefined : "auto"}
        style={{ flexShrink: 0 }}
      />
      {href && <Chevron />}
    </Pressable>
  );
}

/** What the parts above add up to. Its rule takes the color of the surface it is on. */
export function SumTotal({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  const colors = useColors();
  return (
    <View style={[styles.total, { borderTopColor: colors.foreground }]}>
      <Text weight="semibold">{label}</Text>
      <Money size="heading" weight="semibold" value={value} tone="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  total: {
    borderTopWidth: 2,
    paddingTop: 10,
    marginTop: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
});

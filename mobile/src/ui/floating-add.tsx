import { Platform, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { elevation } from "./elevation";
import { Sign } from "./icon";
import { useColors } from "./preferences";

export const floatingAddSize = 56;
/** Room at the end of a page so that its last line can leave the button's place. */
export const floatingAddRoom = floatingAddSize + 24;

/**
 * The main action of a page, always within the thumb's reach. Comes after the scroll view, which
 * has to stay the first element of the screen.
 */
export function FloatingAdd({
  add,
  tab = false,
}: {
  add?: { label: string; href: string };
  /** On a main area, over the system's floating tab bar. */
  tab?: boolean;
}) {
  const colors = useColors();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  if (!add) return null;
  // On Android the page ends above the tab bar.
  const under = Platform.OS === "ios" ? (tab ? 92 : bottom) : tab ? 16 : bottom;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={add.label}
      onPress={() => router.push(add.href as never)}
      style={({ pressed }) => [
        styles.button,
        elevation,
        {
          bottom: Math.max(under, 16),
          backgroundColor: colors.primary,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Sign
        name={{ ios: "plus", android: "add" }}
        size={22}
        tone="primary-foreground"
        weight="semibold"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 20,
    width: floatingAddSize,
    height: floatingAddSize,
    borderRadius: floatingAddSize / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});

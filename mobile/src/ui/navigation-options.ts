import type { ComponentProps } from "react";
import { Platform } from "react-native";
import type { Stack } from "expo-router";
import { face } from "./text";
import { useColors } from "./preferences";

type Options = Extract<
  ComponentProps<typeof Stack>["screenOptions"],
  { title?: string }
>;

/**
 * The native bar in the product's colors and letter; the glass effect stays the system's. A main
 * area writes its own name on the left, with `AreaTitle`.
 */
export function useStackOptions({ area = false } = {}): Options {
  const colors = useColors();
  return {
    ...(area && { headerTitle: "" }),
    headerShadowVisible: false,
    headerTintColor: colors.primary,
    headerTitleStyle: {
      fontFamily: face("semibold"),
      color: colors.foreground,
    },
    // On iOS the bar is clear, and the system covers what scrolls under the name of the page.
    ...(Platform.OS === "ios"
      ? { headerTransparent: true, scrollEdgeEffects: { top: "hard" } }
      : { headerStyle: { backgroundColor: colors.background } }),
    headerBackButtonDisplayMode: "minimal",
    contentStyle: { backgroundColor: colors.background },
  };
}

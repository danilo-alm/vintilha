import type { ReactNode } from "react";
import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { barIcons } from "./bar-icons";
import { useColors, usePreferences } from "./preferences";
import { Text } from "./text";

/**
 * The name of a main area, on the same line as the actions: the system's large title would leave
 * the left of that line empty and push the page down.
 */
export function AreaTitle({ children }: { children: string }) {
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.View hidesSharedBackground>
        <Text
          size="title"
          weight="semibold"
          accessibilityRole="header"
          numberOfLines={1}
        >
          {children}
        </Text>
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  );
}

/** What the bar of a page offers: hide the values, search and, in an item, its own actions. */
export function HeaderActions({
  onSearch,
  values = true,
  children,
}: {
  /** A page without amounts has nothing to hide. */
  values?: boolean;
  onSearch?: () => void;
  /** More `Stack.Toolbar` items, before the common ones. */
  children?: ReactNode;
}) {
  const t = useTranslations("Common");
  const m = useTranslations("Mobile");
  const colors = useColors();
  const { hidden, set } = usePreferences();
  return (
    <Stack.Toolbar placement="right">
      {children}
      {values && (
        <Stack.Toolbar.Button
          icon={hidden ? barIcons.hide : barIcons.show}
          tintColor={colors.foreground}
          accessibilityLabel={t(hidden ? "showValues" : "hideValues")}
          onPress={() => set({ hidden: !hidden })}
        />
      )}
      {onSearch && (
        <Stack.Toolbar.Button
          icon={barIcons.search}
          tintColor={colors.foreground}
          accessibilityLabel={m("search")}
          onPress={onSearch}
        />
      )}
    </Stack.Toolbar>
  );
}

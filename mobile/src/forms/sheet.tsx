import type { ReactNode } from "react";
import { Platform, ScrollView } from "react-native";
import { Stack, useRouter } from "expo-router";
import {
  useHeaderHeight,
  useNavigationState,
  useRoute,
} from "expo-router/react-navigation";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { MutationFailure } from "@/lib/private-write";
import { barIcons } from "~/ui/bar-icons";
import { Notice } from "~/ui/layout";
import { useColors, usePreferences } from "~/ui/preferences";

/** The X of the first step of a sheet; the next ones go back by the bar's own arrow. */
export function CloseButton() {
  const t = useTranslations("Mobile");
  const router = useRouter();
  const { key } = useRoute();
  // This screen's own place: it stays the first while a list opens over it.
  const first = useNavigationState((state) => state.routes[0]?.key === key);
  if (!first) return null;
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button
        icon={barIcons.close}
        iconRenderingMode="template"
        accessibilityLabel={t("close")}
        onPress={() => router.back()}
      />
    </Stack.Toolbar>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  const t = useTranslations("Steps");
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button
        icon={barIcons.back}
        iconRenderingMode="template"
        accessibilityLabel={t("back")}
        onPress={onPress}
      />
    </Stack.Toolbar>
  );
}

/**
 * Content of a form that opens over the page: the native bar has the X on the left and the check on
 * the right, and an error of the write stays in sight above the fields.
 */
export function Sheet({
  title,
  onSave,
  saving = false,
  canSave = true,
  error,
  errorText,
  onBack,
  children,
}: {
  title: string;
  /** To the step before, on the same screen, in place of the X. */
  onBack?: () => void;
  onSave?: () => void;
  saving?: boolean;
  canSave?: boolean;
  error?: MutationFailure | null;
  /** In place of the general text of the failure. */
  errorText?: string | null;
  children: ReactNode;
}) {
  const colors = useColors();
  const { scheme } = usePreferences();
  const t = useTranslations("Mobile");
  const flow = useTranslations("LedgerFlow");
  const height = useHeaderHeight();
  // Only iOS draws the bar over the content.
  const bar = Platform.OS === "ios" ? height : 0;
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      {/* A step before this one, on the same screen, may have had a search. */}
      <Stack.Screen options={{ title, headerSearchBarOptions: undefined }} />
      {onBack ? <BackButton onPress={onBack} /> : <CloseButton />}
      {onSave && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={barIcons.check}
            // The system always tints it white, which is lost on the light violet of the dark theme.
            iconRenderingMode={scheme === "dark" ? "original" : "template"}
            variant="prominent"
            tintColor={colors.primary}
            accessibilityLabel={t("save")}
            disabled={!canSave || saving}
            onPress={onSave}
          />
        </Stack.Toolbar>
      )}
      <ScrollView
        // The space of the bar is part of the content: with the system's own inset, React Native
        // scrolls the first fields under the bar as soon as the keyboard opens.
        contentInsetAdjustmentBehavior="never"
        scrollIndicatorInsets={{ top: bar }}
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing[4],
          paddingTop: bar + spacing[4],
          paddingBottom: spacing[8] + bottom,
          gap: spacing[5],
        }}
      >
        {(error || errorText) && (
          <Notice tone="danger">{errorText ?? flow(error!)}</Notice>
        )}
        {children}
      </ScrollView>
    </>
  );
}

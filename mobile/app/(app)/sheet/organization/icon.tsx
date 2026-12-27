import { useMemo, useState } from "react";
import {
  Pressable,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { radii, spacing } from "@/design/tokens";
import {
  searchLabelIcons,
  type LabelIconKey,
} from "@/modules/transactions/domain/label-icon";
import { CloseButton } from "~/forms/sheet";
import { offeredIcons } from "~/organization/icon-choice";
import { LabelIcon } from "~/ui/icon";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

const gap = 8;

/** The catalog of icons, by subject and with a search. */
export default function IconSheet() {
  const t = useTranslations("LedgerFlow");
  const colors = useColors();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [choice] = useState(offeredIcons);
  const [typed, setTyped] = useState("");
  const wide = width - spacing[4] * 2;
  const columns = Math.max(5, Math.floor((wide + gap) / (52 + gap)));
  const size = Math.floor((wide - gap * (columns - 1)) / columns);
  const sections = useMemo(
    () =>
      searchLabelIcons(typed, (icon) => t(`icon_${icon}`)).map(
        ({ group, icons }) => ({
          group,
          // Each item of the list is one line of the grid.
          data: Array.from(
            { length: Math.ceil(icons.length / columns) },
            (_, row): LabelIconKey[] =>
              icons.slice(row * columns, (row + 1) * columns),
          ),
        }),
      ),
    [columns, t, typed],
  );
  return (
    <>
      <Stack.Screen
        options={{
          title: t("chooseIcon"),
          headerSearchBarOptions: {
            placeholder: t("searchIcons"),
            autoCapitalize: "none",
            hideWhenScrolling: false,
            onChangeText: (event) => setTyped(event.nativeEvent.text),
          },
        }}
      />
      <CloseButton />
      <SectionList
        sections={sections}
        keyExtractor={(row) => row[0]!}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[8],
        }}
        ListEmptyComponent={
          <Text tone="muted-foreground" style={{ paddingTop: spacing[4] }}>
            {t("noIconFound")}
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <Text
            size="small"
            weight="medium"
            tone="muted-foreground"
            accessibilityRole="header"
            style={{ paddingTop: spacing[4], paddingBottom: spacing[2] }}
          >
            {t(`iconGroup_${section.group}`)}
          </Text>
        )}
        renderItem={({ item: row }) => (
          <View style={{ flexDirection: "row", gap, paddingBottom: gap }}>
            {row.map((icon) => {
              const chosen = icon === choice?.value;
              return (
                <Pressable
                  key={icon}
                  accessibilityRole="button"
                  accessibilityLabel={t(`icon_${icon}`)}
                  accessibilityState={{ selected: chosen }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    choice?.onChange(icon);
                    router.back();
                  }}
                  style={({ pressed }) => [
                    styles.icon,
                    {
                      width: size,
                      height: size,
                      borderColor: chosen ? colors.primary : "transparent",
                      backgroundColor:
                        colors[
                          chosen ? "primary-soft" : pressed ? "subtle" : "card"
                        ],
                    },
                  ]}
                >
                  <LabelIcon
                    icon={icon}
                    size={22}
                    tone={chosen ? "primary" : "foreground"}
                  />
                </Pressable>
              );
            })}
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.xl,
    borderCurve: "continuous",
    borderWidth: 1.5,
  },
});

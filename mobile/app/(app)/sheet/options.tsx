import { useState } from "react";
import { FlatList } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { CloseButton } from "~/forms/sheet";
import { offeredOptions } from "~/forms/options";
import { Sign } from "~/ui/icon";
import { Row } from "~/ui/layout";
import { Text } from "~/ui/text";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** The list of a `SelectField`. */
export default function Options() {
  const t = useTranslations("Mobile");
  const router = useRouter();
  const [choice] = useState(offeredOptions);
  const [search, setSearch] = useState("");
  const options = (choice?.options ?? []).filter((option) =>
    plain(option.label).includes(plain(search)),
  );
  return (
    <>
      <Stack.Screen
        options={{
          title: choice?.title ?? "",
          headerSearchBarOptions:
            (choice?.options.length ?? 0) > 8
              ? {
                  placeholder: t("search"),
                  hideWhenScrolling: false,
                  onChangeText: (event) => setSearch(event.nativeEvent.text),
                }
              : undefined,
        }}
      />
      <CloseButton />
      <FlatList
        data={options}
        keyExtractor={(option) => option.value}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text tone="muted-foreground" style={{ padding: spacing[4] }}>
            {t("noResult")}
          </Text>
        }
        renderItem={({ item, index }) => (
          <Row
            lead={item.mark}
            title={item.label}
            note={item.note}
            chevron={false}
            last={index === options.length - 1}
            value={
              item.value === choice?.value && (
                <Sign
                  name={{ ios: "checkmark", android: "check" }}
                  tone="primary"
                  weight="semibold"
                />
              )
            }
            onPress={() => {
              choice?.onChange(item.value);
              router.back();
            }}
          />
        )}
      />
    </>
  );
}

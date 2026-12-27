import { useState, type ReactNode } from "react";
import { FlatList, View } from "react-native";
import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { BankIcon, type IconComponent } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { institutions } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import { searchInstitutions } from "@/modules/institutions/suggestions";
import { ListCard } from "~/entries/pieces";
import type { Option } from "~/forms/options";
import { CloseButton } from "~/forms/sheet";
import { IconTile, InstitutionMark } from "~/ui/icon";
import { Row } from "~/ui/layout";
import { Text } from "~/ui/text";

type Institution = (typeof institutions)[number];

/** Every bank, with its logo, for a `SelectField`. */
export const institutionOptions = (): Option[] =>
  institutions.map(({ id, name }) => ({
    value: id,
    label: name,
    mark: <InstitutionMark institutionId={id} size={28} />,
  }));

/**
 * The first step of what belongs to a bank: the likely ones on top, then all of them, and a search
 * by name. What is not in the catalog comes right after the likely ones and is never lost.
 */
export function InstitutionPicker({
  title,
  question,
  suggested,
  other,
  onChoose,
}: {
  title: string;
  question: string;
  suggested: readonly Institution[];
  other: { value: string; label: string; icon?: IconComponent };
  onChoose: (value: string) => void;
}) {
  const t = useTranslations("BankChoice");
  const [typed, setTyped] = useState("");
  const searching = typed.trim() !== "";
  const first = suggested.map(({ id }) => id);
  const found = searching ? searchInstitutions(typed) : [];
  const rest = institutions.filter(({ id }) => !first.includes(id));
  const line = (institution: Institution) => ({
    value: institution.id,
    label: everydayName(institution),
    mark: <InstitutionMark institutionId={institution.id} />,
  });
  const outside = {
    value: other.value,
    label: other.label,
    mark: <IconTile icon={other.icon ?? BankIcon} />,
  };
  const top = searching
    ? [...found.map(line), outside]
    : [...suggested.map(line), outside];
  const rows = searching ? top : [...top, ...rest.map(line)];
  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerSearchBarOptions: {
            placeholder: t("search"),
            hideWhenScrolling: false,
            autoCapitalize: "none",
            onChangeText: ({ nativeEvent }) => setTyped(nativeEvent.text),
            onCancelButtonPress: () => setTyped(""),
          },
        }}
      />
      <CloseButton />
      <FlatList
        data={rows}
        keyExtractor={({ value }) => value}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: spacing[3],
          paddingBottom: spacing[8],
        }}
        ListHeaderComponent={
          <Heading>
            {searching && !found.length ? t("nothing") : question}
          </Heading>
        }
        renderItem={({ item, index }) => {
          const starts = index === 0 || index === top.length;
          const ends = index === top.length - 1 || index === rows.length - 1;
          return (
            <View
              style={{
                marginTop: index === top.length ? spacing[4] : 0,
              }}
            >
              <ListCard first={starts} last={ends}>
                <Row
                  lead={item.mark}
                  title={item.label}
                  last={ends}
                  onPress={() => onChoose(item.value)}
                />
              </ListCard>
            </View>
          );
        }}
      />
    </>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Text
      size="heading"
      weight="semibold"
      accessibilityLiveRegion="polite"
      style={{ paddingHorizontal: spacing[5], paddingBottom: spacing[3] }}
    >
      {children}
    </Text>
  );
}

import { useState } from "react";
import { FlatList } from "react-native";
import { Stack } from "expo-router";
import { CloseButton } from "~/forms/sheet";
import { offeredSeveral } from "~/planning/multi-select";
import { Sign } from "~/ui/icon";
import { Row } from "~/ui/layout";

/** The list of a `MultiSelectField`: each touch already counts, and the arrow goes back. */
export default function Choose() {
  const [choice] = useState(offeredSeveral);
  const [values, setValues] = useState(() => [...(choice?.values ?? [])]);
  const options = choice?.options ?? [];
  return (
    <>
      <Stack.Screen options={{ title: choice?.title ?? "" }} />
      <CloseButton />
      <FlatList
        data={options}
        extraData={values}
        keyExtractor={(option) => option.value}
        contentInsetAdjustmentBehavior="automatic"
        renderItem={({ item, index }) => (
          <Row
            lead={item.mark}
            title={item.label}
            note={item.note}
            chevron={false}
            last={index === options.length - 1}
            value={
              values.includes(item.value) && (
                <Sign
                  name={{ ios: "checkmark", android: "check" }}
                  tone="primary"
                  weight="semibold"
                />
              )
            }
            onPress={() => {
              const next = values.includes(item.value)
                ? values.filter((value) => value !== item.value)
                : [...values, item.value];
              setValues(next);
              choice?.onChange(next);
            }}
          />
        )}
      />
    </>
  );
}

import { useMemo, useState } from "react";
import { ScrollView } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import {
  matchingPayees,
  type PayeeSuggestion,
} from "@/modules/transactions/read-models/payees";
import { TextField } from "~/forms/fields";
import { Chip } from "./pieces";

/** A text of the person's own, with the names already used that match it one tap away. */
export function NameField<T extends PayeeSuggestion>({
  known,
  value,
  onChange,
  onChoose,
  ...props
}: {
  label: string;
  known: readonly T[];
  value: string;
  onChange: (value: string) => void;
  onChoose: (suggestion: T) => void;
  maxLength: number;
  placeholder?: string;
  error?: string | null;
}) {
  const t = useTranslations("Payees");
  const [typing, setTyping] = useState(false);
  const options = useMemo(
    () => (typing && value.trim() ? matchingPayees(known, value) : []),
    [typing, known, value],
  );
  return (
    <>
      <TextField
        {...props}
        value={value}
        onChangeText={onChange}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        autoCorrect={false}
        returnKeyType="done"
      />
      {options.length > 0 && (
        <ScrollView
          horizontal
          accessibilityLabel={t("suggestions")}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={{
            paddingHorizontal: spacing[4],
            paddingBottom: spacing[3],
            gap: 8,
          }}
        >
          {options.map((option) => (
            <Chip
              key={option.name}
              title={option.name}
              onPress={() => onChoose(option)}
            />
          ))}
        </ScrollView>
      )}
    </>
  );
}

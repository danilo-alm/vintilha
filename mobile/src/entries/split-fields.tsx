import { View } from "react-native";
import { useTranslations } from "use-intl";
import type { MovementPart } from "@/modules/transactions/read-models/movement-answers";
import { splitBalance } from "@/modules/transactions/read-models/split-balance";
import {
  FieldGroup,
  FieldRow,
  MoneyField,
  SelectField,
  TextField,
} from "~/forms/fields";
import type { Option } from "~/forms/options";
import { Sign } from "~/ui/icon";
import { Button, Notice } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

const partLimit = 20;

/** Parts of one entry. The total stays at the top of the sheet; here only its division. */
export function SplitFields({
  total,
  currency,
  parts,
  categories,
  showError,
  onChange,
  onRemove,
}: {
  total: string;
  currency: string;
  parts: readonly MovementPart[];
  categories: readonly Option[];
  showError: boolean;
  onChange: (parts: MovementPart[]) => void;
  onRemove: () => void;
}) {
  const x = useTranslations("LedgerExtras");
  const balance = splitBalance(total, parts);
  const update = (key: string, change: Partial<MovementPart>) =>
    onChange(
      parts.map((part) => (part.key === key ? { ...part, ...change } : part)),
    );
  const firstEmpty = parts.find((part) => !part.amount.trim());
  return (
    <View style={{ gap: 12 }}>
      {parts.map((part, index) => {
        const number = index + 1;
        return (
          <FieldGroup
            key={part.key}
            title={index === 0 ? x("splitTitle") : undefined}
          >
            <SelectField
              label={x("splitCategory", { number })}
              value={part.categoryId}
              options={categories}
              onChange={(categoryId) => update(part.key, { categoryId })}
            />
            <MoneyField
              label={x("splitAmount", { number })}
              currency={currency}
              value={part.amount}
              onChange={(amount) => update(part.key, { amount })}
            />
            <TextField
              label={x("splitNote", { number })}
              maxLength={120}
              placeholder={x("splitNotePlaceholder")}
              value={part.note}
              onChangeText={(note) => update(part.key, { note })}
            />
            {parts.length > 2 && (
              <FieldRow
                label={x("splitRemovePart", { number })}
                onPress={() =>
                  onChange(parts.filter((item) => item.key !== part.key))
                }
              >
                <Sign
                  name={{ ios: "minus.circle", android: "do_not_disturb_on" }}
                  tone="danger"
                  size={18}
                />
              </FieldRow>
            )}
          </FieldGroup>
        );
      })}
      <View
        accessibilityLiveRegion="polite"
        style={{
          minHeight: 28,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        {balance.state === "closed" ? (
          <Text weight="medium" tone="success">
            {x("splitClosed")}
          </Text>
        ) : balance.state === "noTotal" ? (
          <Text tone="muted-foreground">{x("splitNoTotal")}</Text>
        ) : balance.state === "invalidPart" ? (
          <Text tone="danger">{x("splitInvalidPart")}</Text>
        ) : (
          <>
            <Text
              weight="medium"
              tone={balance.state === "over" ? "danger" : undefined}
            >
              {x(balance.state === "over" ? "splitOver" : "splitMissing")}{" "}
              <Money inline value={balance.difference} currency={currency} />
            </Text>
            {balance.state === "missing" && firstEmpty && (
              <Text
                weight="semibold"
                tone="primary"
                accessibilityRole="button"
                onPress={() =>
                  update(firstEmpty.key, { amount: balance.difference })
                }
                style={{ paddingVertical: 10 }}
              >
                {x("splitFill")}
              </Text>
            )}
          </>
        )}
      </View>
      {showError && <Notice tone="danger">{x("splitError")}</Notice>}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button
          variant="soft"
          style={{ flex: 1 }}
          title={x("splitAdd")}
          disabled={parts.length >= partLimit}
          onPress={() =>
            onChange([
              ...parts,
              {
                key: crypto.randomUUID(),
                categoryId: "",
                amount: "",
                note: "",
              },
            ])
          }
        />
        <Button
          variant="ghost"
          style={{ flex: 1 }}
          title={x("splitRemove")}
          onPress={onRemove}
        />
      </View>
    </View>
  );
}

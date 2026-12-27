import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { shareMethods } from "@/modules/sharing/domain/sharing";
import {
  ownerKey,
  splitReading,
  startValue,
  wrongNames,
  type sharingAnswers,
  type SplitRow,
} from "@/modules/sharing/read-models/sharing-answers";
import {
  absoluteAmount,
  isNegative,
  isZeroAmount,
} from "@/modules/transactions/read-models/amounts";
import { FieldGroup, MoneyField, Segmented } from "~/forms/fields";
import { DecimalField } from "~/forms/record";
import { Sign } from "~/ui/icon";
import { useColors } from "~/ui/preferences";
import { face, Money, Text } from "~/ui/text";

type Answers = ReturnType<typeof sharingAnswers>;
const maxPeople = 30;

/** Who takes part in a split and with how much; the parts shown are the ones that will be saved. */
export function SplitPeople({
  values,
  people,
  refused,
  onChange,
}: {
  values: Answers;
  people: readonly string[];
  refused: boolean;
  onChange: (patch: Partial<Answers>) => void;
}) {
  const t = useTranslations("Sharing");
  const method = values.method as (typeof shareMethods)[number];
  const { rows, shares, remaining } = splitReading(values);
  const wrong = refused ? wrongNames(rows) : [];
  const save = (next: readonly SplitRow[], more: Partial<Answers> = {}) =>
    onChange({
      people: JSON.stringify(
        next.map(({ key, person, value }) => ({ key, person, value })),
      ),
      ...more,
    });
  const change = (key: string, patch: Partial<SplitRow>) =>
    save(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const nameOf = (row: SplitRow, index: number) =>
    row.key === ownerKey
      ? t("you")
      : row.person.trim() || t("personNameOf", { number: index });
  const used = new Set(rows.map((row) => row.person.trim()));
  const empty = rows.find((row) => row.key !== ownerKey && !row.person.trim());
  return (
    <View style={{ gap: spacing[3] }}>
      <Segmented
        label={t("method")}
        value={method}
        onChange={(next) =>
          save(
            rows.map((row) => ({ ...row, value: startValue(next) })),
            { method: next },
          )
        }
        options={shareMethods.map((option) => ({
          value: option,
          label: t(`method_${option}`),
        }))}
      />
      <FieldGroup title={t("participants")}>
        {rows.map((row, index) => (
          <Person
            key={row.key}
            row={row}
            // By amount, each one is typed below.
            showShare={method !== "amount"}
            index={index}
            name={nameOf(row, index)}
            error={
              wrong.find(({ key }) => key === row.key) &&
              t(
                wrong.find(({ key }) => key === row.key)!.repeated
                  ? "personDuplicate"
                  : "personMissing",
              )
            }
            onName={(person) => change(row.key, { person })}
            onRemove={
              rows.length > 2 && row.key !== ownerKey
                ? () =>
                    save(
                      rows.filter((item) => item.key !== row.key),
                      values.payer === row.key ? { payer: ownerKey } : {},
                    )
                : undefined
            }
          />
        ))}
        {rows.length < maxPeople && (
          <AddPerson
            onPress={() =>
              save([
                ...rows,
                {
                  key: crypto.randomUUID(),
                  person: "",
                  value: startValue(method),
                },
              ])
            }
          />
        )}
      </FieldGroup>
      {empty && (
        <Suggestions
          people={people.filter((person) => !used.has(person))}
          onChoose={(person) => change(empty.key, { person })}
        />
      )}
      {method !== "equal" && (
        <FieldGroup title={t(`method_${method}`)}>
          {rows.map((row, index) =>
            method === "amount" ? (
              <MoneyField
                key={row.key}
                label={nameOf(row, index)}
                value={row.value}
                onChange={(value) => change(row.key, { value })}
              />
            ) : (
              <DecimalField
                key={row.key}
                label={nameOf(row, index)}
                placeholder="1"
                value={row.value}
                onChange={(value) => change(row.key, { value })}
              />
            ),
          )}
        </FieldGroup>
      )}
      {remaining !== null && (
        <Text
          weight="medium"
          tone={isZeroAmount(remaining) ? "success" : "warning"}
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: spacing[4] }}
        >
          {isZeroAmount(remaining) ? (
            t("amountClosed")
          ) : (
            <>
              {`${t(isNegative(remaining) ? "amountOver" : "amountMissing")} `}
              <Money
                value={absoluteAmount(remaining)}
                tone="warning"
                weight="semibold"
                inline
              />
            </>
          )}
        </Text>
      )}
      {refused && !wrong.length && !shares && (
        <Text tone="danger" style={{ paddingHorizontal: spacing[4] }}>
          {t(method === "amount" ? "sharesAmount" : "sharesInvalid")}
        </Text>
      )}
    </View>
  );
}

function Person({
  row,
  showShare,
  index,
  name,
  error,
  onName,
  onRemove,
}: {
  row: SplitRow & { share: string | null };
  showShare: boolean;
  index: number;
  name: string;
  error?: string | false;
  onName: (person: string) => void;
  onRemove?: () => void;
}) {
  const t = useTranslations("Sharing");
  const colors = useColors();
  return (
    <View style={[styles.line, { borderTopColor: colors.divider }]}>
      <View style={styles.row}>
        {onRemove && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("removePerson", { name })}
            hitSlop={12}
            onPress={onRemove}
          >
            <Sign
              name={{ ios: "minus.circle.fill", android: "remove_circle" }}
              size={20}
              tone="danger"
            />
          </Pressable>
        )}
        {row.key === ownerKey ? (
          <Text size="field" style={{ flex: 1 }}>
            {name}
          </Text>
        ) : (
          <TextInput
            accessibilityLabel={t("personNameOf", { number: index })}
            placeholder={t("personName")}
            placeholderTextColor={colors["muted-foreground"]}
            selectionColor={colors.primary}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={80}
            value={row.person}
            onChangeText={onName}
            style={[styles.input, { color: colors.foreground }]}
          />
        )}
        {showShare && <Money value={row.share} weight="semibold" />}
      </View>
      {error && (
        <Text size="small" tone="danger" style={{ paddingBottom: spacing[2] }}>
          {error}
        </Text>
      )}
    </View>
  );
}

function AddPerson({ onPress }: { onPress: () => void }) {
  const t = useTranslations("Sharing");
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.line,
        { borderTopColor: colors.divider },
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      <View style={styles.row}>
        <Sign
          name={{ ios: "plus.circle.fill", android: "add_circle" }}
          size={20}
          tone="primary"
        />
        <Text size="field" tone="primary" style={{ flex: 1 }}>
          {t("addPerson")}
        </Text>
      </View>
    </Pressable>
  );
}

/** Names already used in this space, one touch instead of typing. */
export function Suggestions({
  people,
  onChoose,
}: {
  people: readonly string[];
  onChoose: (person: string) => void;
}) {
  const colors = useColors();
  if (!people.length) return null;
  return (
    <View style={styles.names}>
      {people.slice(0, 6).map((person) => (
        <Pressable
          key={person}
          accessibilityRole="button"
          onPress={() => onChoose(person)}
          style={({ pressed }) => [
            styles.name,
            { backgroundColor: colors[pressed ? "subtle" : "primary-soft"] },
          ]}
        >
          <Text size="small" weight="medium" tone="primary" numberOfLines={1}>
            {person}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: -StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[4],
  },
  row: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
  input: {
    flex: 1,
    minHeight: 50,
    fontFamily: face("regular"),
    fontSize: 16,
  },
  names: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  name: {
    maxWidth: "100%",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing[4],
    borderRadius: 22,
  },
});

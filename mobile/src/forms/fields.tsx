import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ComponentType,
  type ReactNode,
  type Ref,
} from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text as SizingText,
  TextInput,
  View,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import NativeSegmented, {
  type SegmentedControlProps,
} from "@react-native-segmented-control/segmented-control";
import { useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { radii, spacing } from "@/design/tokens";
import {
  formatMoneyInput,
  moneyDecimalSeparator,
  moneyFromText,
  normalizeMoneyValue,
} from "@/lib/money-input";
import { useDayMonth } from "@/lib/use-day-month";
import { Sign } from "~/ui/icon";
import { useColors, usePreferences } from "~/ui/preferences";
import { face, Text } from "~/ui/text";
import { resumedMoney, typedMoney } from "./money-text";
import { offerOptions, type Option } from "./options";

// The package types its class for an older React.
const SegmentedControl =
  NativeSegmented as unknown as ComponentType<SegmentedControlProps>;
export type InputRef = ComponentRef<typeof TextInput>;

/** Fields of one subject in one card, a line each, as in the system's own forms. */
export function FieldGroup({
  title,
  note,
  outlined = false,
  children,
}: {
  title?: string;
  note?: string;
  /** On a card, where its own background does not tell it apart. */
  outlined?: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      {title && (
        <Text
          size="small"
          weight="medium"
          tone="muted-foreground"
          style={styles.around}
        >
          {title}
        </Text>
      )}
      <View
        style={[
          styles.group,
          { backgroundColor: colors.card },
          outlined && { borderWidth: 1, borderColor: colors.input },
        ]}
      >
        {children}
      </View>
      {note && (
        <Text size="small" tone="muted-foreground" style={styles.around}>
          {note}
        </Text>
      )}
    </View>
  );
}

/** One line: the name on the left and the control on the right; an error goes under them. */
export function FieldRow({
  label,
  error,
  stacked = false,
  children,
  onPress,
  spoken,
  expanded,
}: {
  label: string;
  error?: string | null;
  /** The control under the name, for what needs the whole width. */
  stacked?: boolean;
  children: ReactNode;
  onPress?: () => void;
  /** What a screen reader says of a pressable line, without the names of its signs. */
  spoken?: string;
  /** For a line that shows or hides others. */
  expanded?: boolean;
}) {
  const colors = useColors();
  const rule = { borderTopColor: colors.divider };
  const content = (
    <>
      <View style={stacked ? styles.stacked : styles.beside}>
        <Text size="field" style={stacked ? undefined : { flexShrink: 0 }}>
          {label}
        </Text>
        {children}
      </View>
      {error && (
        <Text
          size="small"
          tone="danger"
          accessibilityLiveRegion="polite"
          style={{ paddingBottom: spacing[2] }}
        >
          {error}
        </Text>
      )}
    </>
  );
  // A disabled Pressable would keep the touch from the field inside it.
  if (!onPress) return <View style={[styles.line, rule]}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={
        spoken && [label, spoken, error].filter(Boolean).join(", ")
      }
      style={({ pressed }) => [
        styles.line,
        rule,
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      {content}
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  multiline,
  stacked = multiline,
  inputRef,
  ...props
}: Omit<TextInputProps, "style"> & {
  label: string;
  error?: string | null;
  /** The text under the name, for a long one in a single line. */
  stacked?: boolean;
  inputRef?: Ref<InputRef>;
}) {
  const colors = useColors();
  return (
    <FieldRow label={label} error={error} stacked={stacked}>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        placeholderTextColor={colors["muted-foreground"]}
        selectionColor={colors.primary}
        multiline={multiline}
        // Otherwise a long address would break at its hyphen.
        lineBreakModeIOS={multiline ? undefined : stacked ? "tail" : "clip"}
        {...props}
        style={[
          styles.input,
          { color: colors.foreground },
          multiline
            ? { minHeight: 72, textAlign: "left" }
            : stacked
              ? styles.under
              : styles.right,
        ]}
      />
    </FieldRow>
  );
}

/** Decimal text in and out ("3.99"); the typing rules are the web's (`src/lib/money-input.ts`). */
function useMoneyText(
  value: string,
  onChange: (value: string) => void,
  allowNegative: boolean,
) {
  const locale = useLocale();
  const [draft, setDraft] = useState<string | null>(null);
  const text =
    draft !== null &&
    moneyFromText(draft, locale) === normalizeMoneyValue(value)
      ? draft
      : formatMoneyInput(value, locale);
  // Two quick keys can arrive before the screen is drawn again; without this the second one would be
  // read as a paste over the old text, and "12" would become "12,00".
  const last = useRef(text);
  useLayoutEffect(() => {
    last.current = text;
  });
  return {
    value: text,
    // Out of focus, iOS would end a tight value in "…".
    lineBreakModeIOS: "clip" as const,
    placeholder: `0${moneyDecimalSeparator(locale)}00`,
    keyboardType: "decimal-pad" as const,
    onFocus: () => setDraft(resumedMoney(text, locale)),
    onBlur: () => setDraft(null),
    onChangeText(raw: string) {
      const next = typedMoney(last.current, raw, locale, allowNegative);
      last.current = next;
      setDraft(next);
      onChange(moneyFromText(next, locale));
    },
  };
}

/**
 * A `TextInput` keeps the width it had when the value changes by itself (3 becomes 3,00 on the way
 * out) and clips a long one. An unseen copy of the text gives the width, so no amount is cut.
 */
function MoneyInput({
  money,
  look,
  inputRef,
  ...props
}: Omit<TextInputProps, "style"> & {
  money: ReturnType<typeof useMoneyText>;
  look: TextStyle;
  inputRef?: Ref<InputRef>;
}) {
  const colors = useColors();
  return (
    <View style={{ flexShrink: 0 }}>
      <SizingText
        aria-hidden
        numberOfLines={1}
        maxFontSizeMultiplier={props.maxFontSizeMultiplier}
        style={[look, styles.sizing]}
      >
        {money.value || money.placeholder}
      </SizingText>
      <TextInput
        ref={inputRef}
        selectionColor={colors.primary}
        {...props}
        {...money}
        style={[look, styles.sized, { color: colors.foreground }]}
      />
    </View>
  );
}

export function MoneyField({
  label,
  value,
  onChange,
  currency = "BRL",
  allowNegative = false,
  error,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  currency?: string;
  allowNegative?: boolean;
  error?: string | null;
  autoFocus?: boolean;
}) {
  const colors = useColors();
  const money = useMoneyText(value, onChange, allowNegative);
  return (
    <FieldRow label={label} error={error}>
      <View style={styles.money}>
        <Text size="field" tone="muted-foreground">
          {currency === "BRL" ? "R$" : currency}
        </Text>
        <MoneyInput
          accessibilityLabel={label}
          placeholderTextColor={colors["muted-foreground"]}
          {...props}
          money={money}
          look={styles.moneyText}
        />
      </View>
    </FieldRow>
  );
}

/** The amount as the subject of the sheet: large, centered and first to be typed. */
export function BigMoney({
  label,
  value,
  onChange,
  currency = "BRL",
  allowNegative = false,
  error,
  autoFocus = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  currency?: string;
  allowNegative?: boolean;
  error?: string | null;
  autoFocus?: boolean;
}) {
  const colors = useColors();
  const input = useRef<InputRef>(null);
  const money = useMoneyText(value, onChange, allowNegative);
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={{ alignItems: "center", paddingVertical: spacing[3], gap: 4 }}
    >
      <Text tone="muted-foreground">{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text size="title" tone="muted-foreground">
          {currency === "BRL" ? "R$" : currency}
        </Text>
        <MoneyInput
          inputRef={input}
          accessibilityLabel={label}
          autoFocus={autoFocus}
          placeholderTextColor={colors.input}
          maxFontSizeMultiplier={1.3}
          money={money}
          look={styles.bigMoneyText}
        />
      </View>
      {error && (
        <Text size="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </Pressable>
  );
}

/** The system's own calendar. Dates are civil days (YYYY-MM-DD), without a time zone. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  error?: string | null;
}) {
  const colors = useColors();
  const { scheme, locale } = usePreferences();
  const day = useDayMonth();
  const [open, setOpen] = useState(false);
  const asDate = (text?: string) => {
    if (!text) return undefined;
    const [year, month, date] = text.split("-").map(Number);
    return new Date(year!, month! - 1, date!, 12);
  };
  const picker = (
    <DateTimePicker
      value={asDate(value)!}
      mode="date"
      display={Platform.OS === "ios" ? "compact" : "default"}
      locale={locale}
      themeVariant={scheme}
      accentColor={colors.primary}
      minimumDate={asDate(min)}
      maximumDate={asDate(max)}
      onDismiss={() => setOpen(false)}
      onValueChange={(_event, date) => {
        setOpen(false);
        const two = (part: number) => String(part).padStart(2, "0");
        onChange(
          `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
        );
      }}
    />
  );
  if (Platform.OS === "ios")
    return (
      <FieldRow label={label} error={error}>
        {picker}
      </FieldRow>
    );
  return (
    <FieldRow label={label} error={error} onPress={() => setOpen(true)}>
      <Text size="field" tone="primary">
        {day(value)}
      </Text>
      {open && picker}
    </FieldRow>
  );
}

/** One of many: opens a searchable list in its own sheet. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
}: {
  label: string;
  value: string | null;
  options: readonly Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
}) {
  const t = useTranslations("Mobile");
  const router = useRouter();
  const chosen = options.find((option) => option.value === value);
  return (
    <FieldRow
      label={label}
      error={error}
      spoken={chosen?.label ?? placeholder ?? t("choose")}
      onPress={() => {
        offerOptions({ title: label, value, options, onChange });
        router.push("/sheet/options");
      }}
    >
      <View style={styles.select}>
        {chosen?.mark}
        <Text
          size="field"
          tone={chosen ? "foreground" : "muted-foreground"}
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {chosen?.label ?? placeholder ?? t("choose")}
        </Text>
        <Sign
          name={{ ios: "chevron.up.chevron.down", android: "unfold_more" }}
          size={13}
        />
      </View>
    </FieldRow>
  );
}

/** A line that says what the fields under it hold, and shows them when asked to. */
export function FoldRow({
  label,
  summary,
  wrong = false,
  open,
  onChange,
}: {
  label: string;
  summary: string;
  /** Something inside has to be corrected. */
  wrong?: boolean;
  open: boolean;
  onChange: (open: boolean) => void;
}) {
  return (
    <FieldRow
      label={label}
      spoken={summary}
      expanded={open}
      onPress={() => onChange(!open)}
    >
      <Text
        size="field"
        tone={wrong ? "danger" : "muted-foreground"}
        style={{ flex: 1, textAlign: "right" }}
      >
        {summary}
      </Text>
      <Sign
        name={
          open
            ? { ios: "chevron.up", android: "keyboard_arrow_up" }
            : { ios: "chevron.down", android: "keyboard_arrow_down" }
        }
        size={12}
        tone="primary"
        weight="semibold"
      />
    </FieldRow>
  );
}

export function SwitchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useColors();
  return (
    <FieldRow label={label}>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary }}
        // React Native pins it to the top of the row.
        style={{ alignSelf: "center" }}
      />
    </FieldRow>
  );
}

/** Two to four short choices, all in sight: the system's segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const colors = useColors();
  const { scheme } = usePreferences();
  const font = { fontFamily: face("medium"), fontSize: 13 };
  return (
    <SegmentedControl
      accessibilityLabel={label}
      appearance={scheme}
      values={options.map((option) => option.label)}
      selectedIndex={options.findIndex((option) => option.value === value)}
      onChange={({ nativeEvent }) => {
        const next = options[nativeEvent.selectedSegmentIndex];
        if (next) onChange(next.value);
      }}
      fontStyle={{ ...font, color: colors["muted-foreground"] }}
      activeFontStyle={{ ...font, color: colors.foreground }}
    />
  );
}

const styles = StyleSheet.create({
  around: { paddingHorizontal: spacing[4] },
  group: {
    borderRadius: radii.xl,
    borderCurve: "continuous",
    overflow: "hidden",
    // Hides the rule of the first line.
    paddingTop: 0,
  },
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: -StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[4],
  },
  beside: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[4],
  },
  stacked: { paddingVertical: spacing[3], gap: 4 },
  input: {
    flex: 1,
    fontFamily: face("regular"),
    fontSize: 16,
    paddingVertical: 12,
  },
  right: { textAlign: "right" },
  under: { flex: 0, minHeight: 32, paddingVertical: 4, textAlign: "left" },
  money: { flexDirection: "row", alignItems: "center", gap: 6 },
  moneyText: {
    fontFamily: face("regular"),
    fontSize: 16,
    paddingVertical: 12,
    textAlign: "right",
  },
  bigMoneyText: {
    fontFamily: face("semibold"),
    fontSize: 40,
    textAlign: "center",
  },
  // Room for the caret at the end.
  sizing: { opacity: 0, paddingHorizontal: 2, minWidth: 64 },
  sized: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  select: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
});

import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { spacing, targets, type ColorToken } from "@/design/tokens";
import { withMinusSign } from "@/lib/format-money";
import { formatDecimal } from "@/modules/investments/components/format-decimal";
import { appPath } from "~/navigation";
import { ShareMark } from "~/ui/charts";
import { Help } from "~/ui/help";
import { Chevron, Sign } from "~/ui/icon";
import { useColors, usePreferences } from "~/ui/preferences";
import { Text, type VintilhaTextProps } from "~/ui/text";

const mask = "••••";
type Look = Omit<VintilhaTextProps, "children">;

/** Quantities and rates are private too: exact decimal in the locale, hidden with the amounts. */
export function DecimalValue({ value, ...look }: Look & { value: string }) {
  const locale = useLocale();
  const t = useTranslations("Common");
  const { hidden } = usePreferences();
  const text = formatDecimal(value, locale);
  return (
    <Text
      {...look}
      accessibilityLabel={hidden ? t("hiddenValue") : text}
      style={[{ fontVariant: ["tabular-nums"] }, look.style]}
    >
      {hidden ? mask : text}
    </Text>
  );
}
/** The same as text, to go inside a sentence. */
export function useDecimal() {
  const locale = useLocale();
  const { hidden } = usePreferences();
  return (value: string) => (hidden ? mask : formatDecimal(value, locale));
}

/** A fraction such as "0.21" read as a percentage; null is a neutral zero (D-37). */
export function PercentValue({
  value,
  ...look
}: Look & { value: string | null }) {
  const locale = useLocale();
  const t = useTranslations("Common");
  const { hidden } = usePreferences();
  const text = withMinusSign(
    new Intl.NumberFormat(locale, {
      style: "percent",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value ?? 0)),
  );
  return (
    <Text
      {...look}
      accessibilityLabel={
        hidden
          ? t("hiddenValue")
          : value === null
            ? `${text} (${t("notCalculated")})`
            : text
      }
      tone={
        hidden
          ? undefined
          : value === null
            ? "muted-foreground"
            : value.startsWith("-")
              ? "danger"
              : undefined
      }
      style={[{ fontVariant: ["tabular-nums"] }, look.style]}
    >
      {hidden ? mask : text}
    </Text>
  );
}

/** A share of the whole, already calculated by the read model, in percent. */
export function useShare() {
  const locale = useLocale();
  const { hidden } = usePreferences();
  return (share: number) =>
    hidden
      ? "••"
      : new Intl.NumberFormat(locale, {
          style: "percent",
          maximumFractionDigits: share < 1 ? 1 : 0,
        }).format(share / 100);
}

/** A name on the left and what it is worth on the right, with what it means one touch away. */
export function ValueLine({
  label,
  help,
  mark,
  detail,
  children,
  href,
  first = false,
}: {
  label: string;
  help?: string;
  /** Its color in the bar above. */
  mark?: ColorToken;
  /** Beside the name, quieter. */
  detail?: string;
  children: ReactNode;
  href?: string;
  first?: boolean;
}) {
  const colors = useColors();
  const router = useRouter();
  const content = (
    <>
      <View style={styles.name}>
        {mark && <ShareMark tone={mark} />}
        <Text style={{ flexShrink: 1 }} numberOfLines={2}>
          {label}
          {detail && <Text tone="muted-foreground">{`  ${detail}`}</Text>}
        </Text>
        {help && <Help label={label}>{help}</Help>}
      </View>
      <View style={{ flexShrink: 0, maxWidth: "62%" }}>{children}</View>
      {href && <Chevron />}
    </>
  );
  const line = [
    styles.line,
    !first && {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.divider,
    },
  ];
  if (!href) return <View style={line}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(appPath(href))}
      style={({ pressed }) => [line, pressed && { opacity: 0.6 }]}
    >
      {content}
    </Pressable>
  );
}

/** One more of what the block lists. */
export function AddButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.add,
        { backgroundColor: colors[pressed ? "subtle" : "primary-soft"] },
      ]}
    >
      <Sign
        name={{ ios: "plus", android: "add" }}
        tone="primary"
        weight="semibold"
        size={15}
      />
    </Pressable>
  );
}

/** Shows the rest of a list. */
export function TextButton({
  title,
  onPress,
  pending = false,
}: {
  title: string;
  onPress: () => void;
  pending?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: pending, disabled: pending }}
      disabled={pending}
      onPress={onPress}
      style={({ pressed }) => [
        styles.text,
        (pressed || pending) && { opacity: 0.6 },
      ]}
    >
      <Text weight="semibold" tone="primary">
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: {
    minHeight: targets.touch,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: 6,
  },
  name: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  add: {
    width: 34,
    height: 34,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { minHeight: targets.touch, justifyContent: "center" },
});

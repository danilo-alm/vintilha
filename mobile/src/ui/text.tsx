import { Platform, Text as NativeText, type TextProps } from "react-native";
import { useLocale, useTranslations } from "use-intl";
import { formatMoney } from "@/lib/format-money";
import type { ColorToken } from "@/design/tokens";
import { useColors, usePreferences } from "./preferences";

const faces = Platform.select({
  android: {
    regular: "IBMPlexSans_400Regular",
    medium: "IBMPlexSans_500Medium",
    semibold: "IBMPlexSans_600SemiBold",
  },
  default: {
    regular: "IBMPlexSans-Regular",
    medium: "IBMPlexSans-Medium",
    semibold: "IBMPlexSans-SemiBold",
  },
});
export type Weight = keyof typeof faces;
export const face = (weight: Weight) => faces[weight];

/** The sizes in use, from the notes to the number that the page answers with. */
const sizes = {
  caption: [12, 16],
  small: [13, 18],
  body: [15, 20],
  field: [16, 24],
  heading: [17, 22],
  figure: [20, 28],
  title: [25, 32],
  total: [34, 41],
} as const;
export type Size = keyof typeof sizes;

export interface VintilhaTextProps extends TextProps {
  size?: Size;
  weight?: Weight;
  tone?: ColorToken;
}

export function Text({
  size = "body",
  weight = "regular",
  tone,
  style,
  ...props
}: VintilhaTextProps) {
  const colors = useColors();
  const [fontSize, lineHeight] = sizes[size];
  return (
    <NativeText
      maxFontSizeMultiplier={size === "total" || size === "title" ? 1.3 : 1.6}
      {...props}
      style={[
        {
          fontFamily: face(weight),
          fontSize,
          lineHeight,
          color: colors[tone ?? "foreground"],
        },
        style,
      ]}
    />
  );
}

/** Inside a `Text`: keeps its size and only changes what is said. */
export function Strong({ tone, ...props }: TextProps & { tone?: ColorToken }) {
  const colors = useColors();
  return (
    <NativeText
      {...props}
      style={[
        { fontFamily: face("semibold") },
        tone && { color: colors[tone] },
        props.style,
      ]}
    />
  );
}

const mask = "••••••";
const zero = /^-?0+(\.0+)?$/;

/** The written amount and how it is spoken; null is a neutral zero (D-37) and never a total. */
export function useMoney() {
  const locale = useLocale();
  const { hidden } = usePreferences();
  return (value: string | null, currency = "BRL") =>
    hidden ? mask : formatMoney(value ?? "0.00", locale, currency);
}

/**
 * An amount. It nests in a sentence (then it takes the size around it) or stands alone. With values
 * hidden neither the text, the color nor the screen reader tells anything about it.
 */
export function Money({
  value,
  currency = "BRL",
  tone,
  signed = false,
  sign,
  inline = false,
  ...props
}: Omit<VintilhaTextProps, "tone" | "children"> & {
  value: string | null;
  currency?: string;
  /** "auto": negative reads as danger and zero as neutral. Any color token is also accepted. */
  tone?: "auto" | ColorToken;
  /** What comes in is written with a plus. */
  signed?: boolean;
  /** A sign that the amount itself does not carry, such as in a sum. */
  sign?: "plus" | "minus";
  /** Inside another `Text`. */
  inline?: boolean;
}) {
  const t = useTranslations("Common");
  const colors = useColors();
  const { hidden } = usePreferences();
  const money = useMoney();
  const isZero = value === null || zero.test(value);
  const color: ColorToken | undefined = hidden
    ? undefined
    : value === null
      ? "muted-foreground"
      : tone === "auto"
        ? isZero
          ? "muted-foreground"
          : value.startsWith("-")
            ? "danger"
            : undefined
        : tone;
  const before =
    sign === "minus"
      ? "\u2212"
      : sign === "plus" || (signed && !isZero && !value!.startsWith("-"))
        ? "+"
        : "";
  const text = `${hidden && !sign ? "" : before}${money(value, currency)}`;
  const label = hidden
    ? t("hiddenValue")
    : value === null
      ? `${text} (${t("notCalculated")})`
      : text;
  if (inline)
    return (
      <NativeText
        accessibilityLabel={label}
        style={[color && { color: colors[color] }, props.style]}
      >
        {text}
      </NativeText>
    );
  return (
    <Text
      accessibilityLabel={label}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      {...props}
      tone={color}
      style={[{ fontVariant: ["tabular-nums"] }, props.style]}
    >
      {text}
    </Text>
  );
}

/** A text that comes from private amounts, such as a percentage. */
export function useMasked() {
  const { hidden } = usePreferences();
  return (text: string) => (hidden ? "••" : text);
}

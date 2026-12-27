import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { radii, spacing } from "@/design/tokens";
import { defaultLabelIcon } from "@/modules/transactions/domain/label-icon";
import type { Label } from "@/modules/transactions/domain/ledger";
import { appPath } from "~/navigation";
import { Chevron, LabelIcon, Sign, type SymbolName } from "~/ui/icon";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

/** One line of a card that is a virtualized list: only its ends are round. */
export function ListCard({
  first,
  last,
  children,
}: {
  first: boolean;
  last: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const outline = colors.outline === "transparent" ? 0 : 1;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.outline,
          borderLeftWidth: outline,
          borderRightWidth: outline,
          borderTopWidth: first ? outline : 0,
          borderBottomWidth: last ? outline : 0,
        },
        first && styles.first,
        last && styles.last,
      ]}
    >
      {children}
    </View>
  );
}

/** A short choice in sight: pressed when it is on, and with an X when it removes itself. */
export function Chip({
  title,
  on = false,
  removable = false,
  icon,
  lead,
  onPress,
  accessibilityLabel,
}: {
  title: string;
  on?: boolean;
  removable?: boolean;
  icon?: SymbolName;
  lead?: ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const tone = on ? "primary" : "foreground";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={removable ? undefined : { selected: on }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: on ? colors["primary-soft"] : colors.card,
          borderColor: on ? colors["primary-soft"] : colors.divider,
        },
        pressed && { opacity: 0.6 },
      ]}
    >
      {icon && <Sign name={icon} size={14} tone={tone} />}
      {lead}
      <Text
        weight="medium"
        tone={tone}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {title}
      </Text>
      {removable && (
        <Sign
          name={{ ios: "xmark", android: "close" }}
          size={10}
          tone={tone}
          weight="semibold"
        />
      )}
    </Pressable>
  );
}

/** What is known about something: the name of the fact, and the answer beside it. */
export function FactRow({
  label,
  value,
  lead,
  hint,
  aside,
  href,
  tone,
  last = false,
}: {
  label: string;
  value: string;
  lead?: ReactNode;
  hint?: ReactNode;
  /** An amount under the answer. */
  aside?: ReactNode;
  href?: string;
  tone?: "warning";
  last?: boolean;
}) {
  const colors = useColors();
  const router = useRouter();
  return (
    <Pressable
      disabled={!href}
      accessible
      accessibilityRole={href ? "link" : undefined}
      onPress={() => href && router.push(appPath(href))}
      style={({ pressed }) => [
        { paddingHorizontal: spacing[4] },
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      <View
        style={[
          styles.fact,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.divider,
          },
        ]}
      >
        <Text tone="muted-foreground" style={{ flexShrink: 0 }}>
          {label}
        </Text>
        <View style={styles.answer}>
          <View style={styles.value}>
            {lead}
            <Text weight="medium" tone={tone} style={styles.right}>
              {value}
            </Text>
          </View>
          {typeof hint === "string" ? (
            <Text size="small" tone="muted-foreground" style={styles.right}>
              {hint}
            </Text>
          ) : (
            hint
          )}
          {aside}
        </View>
        {href && <Chevron />}
      </View>
    </Pressable>
  );
}

type NamedLabel = Pick<Label, "name" | "type" | "icon">;
export const labelMark = (label?: NamedLabel) => (
  <LabelIcon
    icon={
      label ? (label.icon ?? defaultLabelIcon(label.type)) : "uncategorized"
    }
    tone={label ? "muted-foreground" : "warning"}
  />
);

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing[4], overflow: "hidden" },
  first: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: 4,
  },
  last: {
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
    paddingBottom: 4,
  },
  chip: {
    minHeight: 36,
    maxWidth: "100%",
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  fact: {
    minHeight: 50,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[4],
  },
  answer: { flex: 1, minWidth: 0, alignItems: "flex-end", gap: 2 },
  value: { flexDirection: "row", alignItems: "center", gap: 6 },
  right: { textAlign: "right", flexShrink: 1 },
});

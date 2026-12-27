import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useIsFocused } from "expo-router/react-navigation";
import { useRouter } from "expo-router";
import { radii, spacing } from "@/design/tokens";
import type { ColorToken } from "@/design/tokens";
import { useEntityStore } from "@/lib/private-query-client";
import { useTranslations } from "use-intl";
import { appPath } from "~/navigation";
import { Chevron, Sign, type SymbolName } from "./icon";
import { Surface, useColors, usePreferences } from "./preferences";
import { Text } from "./text";

/** Space between the blocks of a page, and from them to the edge. */
export const gap = spacing[3];

/** Pull to refresh from the change feed, for any scroll view or list. */
export function usePullToRefresh(also?: () => Promise<unknown>) {
  const colors = useColors();
  const store = useEntityStore();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <RefreshControl
      refreshing={refreshing}
      tintColor={colors["muted-foreground"]}
      onRefresh={async () => {
        setRefreshing(true);
        await Promise.all([store.catchUp(), also?.()]);
        setRefreshing(false);
      }}
    />
  );
}

/** A page that scrolls under the native bars, with pull to refresh from the change feed. */
export function Screen({
  children,
  refreshable = true,
  onRefresh,
  typing = true,
  footer,
}: {
  children: ReactNode;
  refreshable?: boolean;
  /** What this page reads besides the entities. */
  onRefresh?: () => Promise<unknown>;
  /** False where nothing is typed: the keyboard of a system picker above would scroll the page. */
  typing?: boolean;
  /** Fixed under the content. */
  footer?: ReactNode;
}) {
  const refresh = usePullToRefresh(onRefresh);
  // The keyboard of a sheet above is not of this page: it would come back scrolled.
  const focused = useIsFocused();
  return (
    // No wrapper and no background: the native bar follows the scroll view, and draws the large
    // title behind it. The stack paints the page.
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={typing && focused}
        contentContainerStyle={styles.page}
        refreshControl={refreshable ? refresh : undefined}
      >
        {children}
      </ScrollView>
      {footer}
    </>
  );
}

export function Card({
  children,
  style,
  flush = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Rows reach the edge and bring their own padding. */
  flush?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.outline,
          borderWidth: colors.outline === "transparent" ? 0 : 1,
        },
        flush ? { overflow: "hidden" } : styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** The one night block of a page: the number that the page exists to answer. */
export function Anchor({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { anchor } = usePreferences();
  return (
    <Surface value={anchor}>
      <Card style={style}>{children}</Card>
    </Surface>
  );
}

/** Title of a block and the way to the rest of it. */
export function BlockTitle({
  title,
  note,
  href,
  action,
  label,
  children,
}: {
  title: string;
  note?: string;
  href?: string;
  action?: string;
  label?: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  return (
    <View style={styles.title}>
      <View style={{ flex: 1 }}>
        <Text size="heading" weight="semibold" accessibilityRole="header">
          {title}
        </Text>
        {note && (
          <Text size="small" tone="muted-foreground">
            {note}
          </Text>
        )}
      </View>
      {href && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={label ?? action}
          hitSlop={12}
          onPress={() => router.push(appPath(href))}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text weight="semibold" size="body" tone="primary">
            {action}
          </Text>
          <Sign
            name={{ ios: "chevron.right", android: "chevron_right" }}
            size={11}
            tone="primary"
            weight="semibold"
          />
        </Pressable>
      )}
      {children}
    </View>
  );
}

/** A titled card, the common block of a page. */
export function Panel({
  children,
  ...title
}: Parameters<typeof BlockTitle>[0]) {
  return (
    <Card>
      <BlockTitle {...title} />
      <View style={{ marginTop: spacing[2] }}>{children}</View>
    </Card>
  );
}

/**
 * A line of a list. The whole line is the target. Text on the left shrinks; the value never does.
 * Consecutive rows draw their own rule with `last` unset.
 */
export function Row({
  lead,
  title,
  note,
  value,
  valueNote,
  href,
  onPress,
  chevron = true,
  last = false,
  inset = true,
  grouped = true,
  accessibilityLabel,
}: {
  lead?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  value?: ReactNode;
  valueNote?: ReactNode;
  /** An address of the web or of the app; both lead to the same screen. */
  href?: string;
  onPress?: () => void;
  chevron?: boolean;
  last?: boolean;
  /** Inside a `flush` card: brings the side padding. */
  inset?: boolean;
  /** Off when the line itself does nothing but holds buttons, each read on its own. */
  grouped?: boolean;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const router = useRouter();
  const press =
    onPress ?? (href ? () => router.push(appPath(href)) : undefined);
  const content = (
    <View
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.divider,
        },
      ]}
    >
      {lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? (
          <Text weight="medium" numberOfLines={1}>
            {title}
          </Text>
        ) : (
          title
        )}
        {typeof note === "string" ? (
          <Text size="small" tone="muted-foreground" numberOfLines={1}>
            {note}
          </Text>
        ) : (
          note
        )}
      </View>
      {(value || valueNote) && (
        <View style={{ alignItems: "flex-end", flexShrink: 0 }}>
          {value}
          {typeof valueNote === "string" ? (
            <Text size="small" tone="muted-foreground">
              {valueNote}
            </Text>
          ) : (
            valueNote
          )}
        </View>
      )}
      {press && chevron && <Chevron />}
    </View>
  );
  const side = inset && { paddingHorizontal: spacing[4] };
  // Not a disabled Pressable, which a screen reader announces as unavailable.
  if (!press)
    return (
      <View
        accessible={grouped}
        accessibilityLabel={accessibilityLabel}
        style={side}
      >
        {content}
      </View>
    );
  return (
    <Pressable
      accessible
      accessibilityRole={href ? "link" : "button"}
      accessibilityLabel={accessibilityLabel}
      onPress={press}
      style={({ pressed }) => [
        side,
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      {content}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  pending = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "soft" | "ghost" | "danger";
  pending?: boolean;
  disabled?: boolean;
  icon?: SymbolName;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const look = {
    primary: ["primary", "action-pressed", "primary-foreground"],
    soft: ["primary-soft", "subtle", "primary"],
    ghost: [null, "subtle", "primary"],
    danger: ["danger-soft", "subtle", "danger"],
  }[variant] as [ColorToken | null, ColorToken, ColorToken];
  const off = disabled || pending;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: pending }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: pressed
            ? colors[look[1]]
            : look[0]
              ? colors[look[0]]
              : "transparent",
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {pending ? (
        <ActivityIndicator color={colors[look[2]]} />
      ) : (
        icon && <Sign name={icon} size={16} tone={look[2]} weight="semibold" />
      )}
      <Text size="field" weight="semibold" tone={look[2]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

const tones = {
  warning: ["warning-soft", "warning"],
  danger: ["danger-soft", "danger"],
  success: ["success-soft", "success"],
  info: ["info-soft", "info"],
  neutral: ["subtle", "muted-foreground"],
  primary: ["primary-soft", "primary"],
} as const satisfies Record<string, readonly [ColorToken, ColorToken]>;
export type Tone = keyof typeof tones;

export function Badge({ tone, children }: { tone: Tone; children: string }) {
  const colors = useColors();
  const [background, foreground] = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[background] }]}>
      <Text size="caption" weight="medium" tone={foreground} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** Something the person must know on this page: an error, a warning, a consequence. */
export function Notice({
  tone,
  children,
  action,
}: {
  tone: Tone;
  children: ReactNode;
  action?: { title: string; onPress: () => void };
}) {
  const colors = useColors();
  return (
    <View
      accessibilityRole={tone === "danger" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: colors[tones[tone][0]] }]}
    >
      <Text>{children}</Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={action.onPress}
        >
          <Text weight="semibold" tone="primary">
            {action.title}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** A list with nothing yet: what will appear here and how to start. */
export function EmptyState({
  title,
  note,
  action,
}: {
  title: string;
  note?: string;
  action?: { title: string; onPress: () => void };
}) {
  return (
    <Card style={{ gap: spacing[2], paddingVertical: spacing[6] }}>
      <Text size="heading" weight="semibold">
        {title}
      </Text>
      {note && <Text tone="muted-foreground">{note}</Text>}
      {action && (
        <Button {...action} variant="soft" style={{ marginTop: spacing[2] }} />
      )}
    </Card>
  );
}

/** While the collections of a page arrive: blocks of about its shape. */
export function Loading({
  blocks = [220, 160, 200],
  head,
}: {
  blocks?: number[];
  /** What stays in sight, such as the way to the other areas. */
  head?: ReactNode;
}) {
  const colors = useColors();
  const t = useTranslations("Mobile");
  return (
    <Screen refreshable={false}>
      {head}
      <View
        accessible
        accessibilityLabel={t("loading")}
        accessibilityRole="progressbar"
        style={{ gap }}
      >
        {blocks.map((height, index) => (
          <View
            key={index}
            style={{
              height,
              borderRadius: radii.xl,
              backgroundColor: colors.skeleton,
            }}
          />
        ))}
      </View>
    </Screen>
  );
}

/** The collections could not be read, and there is no copy on this device. */
export function LoadError({
  retry,
  head,
}: {
  retry: () => void;
  head?: ReactNode;
}) {
  const t = useTranslations("OverviewExtras");
  return (
    <Screen refreshable={false}>
      {head}
      <Notice tone="danger" action={{ title: t("retry"), onPress: retry }}>
        {t("loadError")}
      </Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: {
    padding: spacing[4],
    paddingTop: spacing[2],
    // The floating add button must not cover the last line.
    paddingBottom: 80,
    gap,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  card: { borderRadius: radii.xl, borderCurve: "continuous" },
  padded: { paddingHorizontal: spacing[4], paddingVertical: 18 },
  title: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
  more: { flexDirection: "row", alignItems: "center", gap: 4 },
  pressed: { opacity: 0.6 },
  row: {
    minHeight: 60,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
  button: {
    minHeight: 48,
    paddingHorizontal: spacing[5],
    borderRadius: radii.control,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
  },
  badge: {
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: "flex-start",
  },
  notice: {
    borderRadius: radii.xl,
    borderCurve: "continuous",
    padding: spacing[4],
    gap: spacing[2],
  },
});

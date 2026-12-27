import type { ReactNode } from "react";
import { Linking, StyleSheet, View, type DimensionValue } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { radii, spacing } from "@/design/tokens";
import {
  stateTones,
  useKeysAlarm,
} from "@/modules/open-finance/connection-texts";
import { pluggyAddress } from "@/modules/open-finance/read-models/connect-flow";
import {
  canRead,
  type ConnectionState,
  type ConnectionsView,
  type Coverage,
} from "@/modules/open-finance/read-models/connections";
import { StateDot, type DotState } from "~/ui/charts";
import { Badge, Button, Notice } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

/** The sheet that adds a bank, or that goes on with one already here. */
export const bankSheet = (values: {
  bank?: string;
  connection?: string;
  start?: "id" | "read";
}) => `/sheet/connections/bank?${new URLSearchParams(values)}` as never;

export const openPluggy = () => void Linking.openURL(pluggyAddress);

export function PluggyButton({
  variant = "soft",
}: {
  variant?: "soft" | "ghost";
}) {
  const t = useTranslations("Connections");
  return (
    <Button
      title={t("openPluggy")}
      variant={variant}
      icon={{ ios: "arrow.up.right", android: "open_in_new" }}
      onPress={openPluggy}
    />
  );
}

/** A bank in order needs no label. */
export function StateBadge({ state }: { state: ConnectionState }) {
  const t = useTranslations("Connections");
  return state === "current" ? null : (
    <Badge tone={stateTones[state]}>{t(`state_${state}`)}</Badge>
  );
}

/** Nothing is read until the person acts: what happened, and the way out under it. */
export function Alarm({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.alarm, { backgroundColor: colors["danger-soft"] }]}>
      <View accessible accessibilityRole="alert">
        <Text weight="semibold" tone="danger">
          {title}
        </Text>
        <Text>{note}</Text>
      </View>
      {children}
    </View>
  );
}

/** What stands above the page: a test installation, keys that do not serve, a failure. */
export function Notices({
  view,
  error,
}: {
  view: ConnectionsView;
  error: string;
}) {
  const t = useTranslations("Connections");
  const router = useRouter();
  const alarm = useKeysAlarm()(view.keys);
  return (
    <>
      {view.testOnly && <Notice tone="info">{t("testOnly")}</Notice>}
      {view.connections.length > 0 && !canRead(view) && (
        <Alarm title={alarm.title} note={alarm.note}>
          <Button
            title={alarm.action}
            onPress={() =>
              router.push("/sheet/connections/keys/change" as never)
            }
          />
        </Alarm>
      )}
      {!!error && <Notice tone="danger">{error}</Notice>}
    </>
  );
}

const percent = (value: number): DimensionValue => `${value}%`;
/**
 * Up to which day the bank has told: a full line while it answered, dots for the days that are
 * missing until today. Decorative, because the dates are written beside it.
 */
export function CoverageTrail({
  coverage: { from, to, stopped },
  problem,
}: {
  coverage: Coverage;
  /** It ends in a problem, even when no whole day is missing yet. */
  problem: boolean;
}) {
  const colors = useColors();
  return (
    <View aria-hidden style={styles.trail}>
      <View style={{ flex: 1 }}>
        <View
          style={[
            styles.told,
            {
              left: percent(from),
              right: percent(100 - to),
              backgroundColor: colors.trail,
            },
          ]}
        />
        {stopped && (
          <View
            style={[
              styles.missing,
              { left: percent(to), borderColor: colors.danger },
            ]}
          />
        )}
        <View
          style={[
            styles.end,
            {
              left: percent(to),
              backgroundColor: problem ? colors.card : colors.today,
              borderColor: problem ? colors.danger : colors.today,
            },
          ]}
        />
      </View>
    </View>
  );
}

/** One step of a way, on the same line as the trail. */
export function Stage({
  state,
  title,
  note,
  quiet = false,
  compact = false,
  last = false,
  children,
}: {
  state: DotState;
  title: string;
  note?: ReactNode;
  /** Its turn has not come. */
  quiet?: boolean;
  /** A moment in a list, not a part of the page. */
  compact?: boolean;
  last?: boolean;
  children?: ReactNode;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.stage,
        !last && { paddingBottom: spacing[compact ? 3 : 6] },
      ]}
    >
      <View style={styles.rail}>
        {!last && (
          <View
            style={[
              styles.line,
              {
                bottom: -(spacing[compact ? 3 : 6] + 4),
                borderColor: colors.trail,
                borderStyle: state === "done" ? "solid" : "dotted",
              },
            ]}
          />
        )}
        <StateDot state={state} size={12} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          size={compact ? "body" : "heading"}
          weight={compact ? "medium" : "semibold"}
          accessibilityRole={compact ? undefined : "header"}
          tone={
            state === "late" ? "danger" : quiet ? "muted-foreground" : undefined
          }
        >
          {title}
        </Text>
        {!!note && (
          <Text size={compact ? "small" : "body"} tone="muted-foreground">
            {note}
          </Text>
        )}
        {children && (
          <View
            style={
              compact ? undefined : { marginTop: spacing[3], gap: spacing[3] }
            }
          >
            {children}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  alarm: {
    borderRadius: radii.xl,
    borderCurve: "continuous",
    padding: spacing[4],
    gap: spacing[3],
  },
  trail: { height: 12, paddingHorizontal: 6 },
  told: { position: "absolute", top: 4, height: 4, borderRadius: 2 },
  missing: {
    position: "absolute",
    top: 5,
    right: 0,
    height: 0,
    marginLeft: 8,
    borderTopWidth: 2,
    borderStyle: "dotted",
  },
  end: {
    position: "absolute",
    top: 0,
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
    borderWidth: 3,
  },
  stage: { flexDirection: "row", gap: spacing[3] },
  rail: { width: 12, alignItems: "center", paddingTop: 4 },
  line: {
    position: "absolute",
    top: 16,
    width: 0,
    borderLeftWidth: 2,
  },
});

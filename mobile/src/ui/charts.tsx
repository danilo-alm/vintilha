import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { motion, radii, spacing, type ColorToken } from "@/design/tokens";
import type {
  TrailDetail,
  TrailMark,
} from "@/components/financial/trail-chart";
import { withMinusSign } from "@/lib/format-money";
import {
  axisMarks,
  labelBelow,
  nearestPoint,
  trailPath,
} from "@/lib/trail-path";
import { appPath } from "~/navigation";
import { useColors, usePreferences } from "./preferences";
import { face, Text } from "./text";

const regular = { fontFamily: face("regular"), fontSize: 12 } as const;

/** The width of the box, once it is laid out. */
function useBox() {
  const [width, setWidth] = useState(0);
  return [
    width,
    (event: { nativeEvent: { layout: { width: number } } }) =>
      setWidth(Math.round(event.nativeEvent.layout.width)),
  ] as const;
}

/**
 * The trail (D-80): solid happened, dotted is expected, violet is today. Dragging a finger over it
 * reads each day; a screen reader goes through the same points as an adjustable control.
 */
export function TrailChart({
  points: given,
  axis,
  label,
  height = 176,
  zero = false,
  smooth = false,
  floor,
}: {
  points: readonly TrailMark[];
  axis: readonly { x: number; text: string; wide?: boolean }[];
  label: string;
  height?: number;
  /** Counts from zero and fills what is under the line. */
  zero?: boolean;
  smooth?: boolean;
  /** A level that matters, such as what goals keep. */
  floor?: { value: string; label: string };
}) {
  const common = useTranslations("Common");
  const trail = useTranslations("Trail");
  const colors = useColors();
  const { hidden } = usePreferences();
  const [width, onLayout] = useBox();
  const fade = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const drawing = useMemo(() => {
    const points = given.map((point) => ({
      ...point,
      label: point.wide === "all" ? undefined : point.label,
      note: point.wide ? undefined : point.note,
    }));
    const noted = points.some((point) => point.note && !point.below);
    const labelled = points.some((point) => point.label && !point.below);
    const top = noted ? 40 : labelled ? 30 : 14;
    // Only heights of the drawing: nothing here goes back to being an amount.
    const amounts = [
      ...points.map((point) => Number(point.value)),
      ...(floor ? [Number(floor.value)] : []),
      ...(zero ? [0] : []),
    ];
    const low = Math.min(...amounts);
    const span = Math.max(...amounts) - low || 1;
    const X = (x: number) => 8 + x * (width - 18);
    const Y = (value: string | number) =>
      top + (1 - (Number(value) - low) / span) * (height - top - 24);
    const placed = points.map((point) => ({
      ...point,
      cx: X(point.x),
      cy: Y(point.value),
    }));
    return { X, Y, placed, base: Y(zero ? 0 : low) };
  }, [given, floor, zero, width, height]);
  const { X, Y, placed, base } = drawing;
  const places = placed.map(({ cx, cy }) => ({ x: cx, y: cy }));
  const explained = placed.filter((point) => point.detail);
  const start = Math.max(
    0,
    explained.findIndex((point) => point.mark === "today"),
  );
  const chosen = picked === null ? undefined : explained[picked];
  const pick = (x: number, y: number) => {
    const next = nearestPoint(
      explained.map(({ cx, cy, mark }) => ({ x: cx, y: cy, mark })),
      { x, y },
    );
    if (next < 0 || next === picked) return;
    void Haptics.selectionAsync();
    setPicked(next);
  };
  const clear = () => setPicked(null);
  // A short hold starts the reading, so that a swipe still scrolls the page.
  const gesture = Gesture.Exclusive(
    Gesture.Pan()
      .activateAfterLongPress(140)
      .onStart((event) => scheduleOnRN(pick, event.x, event.y))
      .onUpdate((event) => scheduleOnRN(pick, event.x, event.y))
      .onFinalize(() => scheduleOnRN(clear)),
    Gesture.Tap().onEnd((event) => scheduleOnRN(pick, event.x, event.y)),
  );
  if (hidden)
    return (
      <View
        onLayout={onLayout}
        accessible
        accessibilityLabel={common("chartHidden")}
      >
        <Svg width={width} height={height}>
          <Path
            d={`M8 ${height / 2}H${Math.max(8, width - 10)}`}
            stroke={colors.divider}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray="1 12"
          />
          <Circle cx={width - 10} cy={height / 2} r={7} fill={colors.today} />
        </Svg>
      </View>
    );
  const line = (list: typeof placed) =>
    trailPath(
      list.map(({ cx, cy }) => ({ x: cx, y: cy })),
      smooth,
    );
  const now = placed.findIndex((point) => point.mark === "today");
  const past = now < 0 ? placed : placed.slice(0, now + 1);
  const ahead = now < 0 ? [] : placed.slice(now);
  const current = explained[picked ?? start]?.detail;
  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <GestureDetector gesture={gesture}>
          <View
            accessible
            accessibilityRole={current ? "adjustable" : "image"}
            accessibilityLabel={label}
            accessibilityValue={current ? { text: current.text } : undefined}
            accessibilityHint={
              current ? trail("explore", { chart: label }) : undefined
            }
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={({ nativeEvent }) =>
              setPicked((value) => {
                const from = value ?? start;
                return nativeEvent.actionName === "increment"
                  ? Math.min(explained.length - 1, from + 1)
                  : Math.max(0, from - 1);
              })
            }
          >
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.trail} stopOpacity={0.3} />
                  <Stop
                    offset="1"
                    stopColor={colors.trail}
                    stopOpacity={0.04}
                  />
                </LinearGradient>
              </Defs>
              {axis
                .filter(
                  (mark) =>
                    !mark.wide && (mark.x >= 0.98 || (1 - mark.x) * width > 58),
                )
                .map((mark) => (
                  <SvgText
                    key={`${mark.x}-${mark.text}`}
                    {...regular}
                    x={X(mark.x)}
                    y={height - 5}
                    fill={colors["muted-foreground"]}
                    textAnchor={
                      mark.x <= 0.02
                        ? "start"
                        : mark.x >= 0.98
                          ? "end"
                          : "middle"
                    }
                  >
                    {mark.text}
                  </SvgText>
                ))}
              {zero && past.length > 1 && (
                <Path
                  d={`${line(past)}V${base}H${past[0]!.cx}Z`}
                  fill={`url(#${fade})`}
                />
              )}
              {zero && (
                <Path
                  d={`M8 ${base}H${width - 10}`}
                  stroke={colors.divider}
                  strokeWidth={1}
                />
              )}
              {floor && (
                <G>
                  <Path
                    d={`M8 ${Y(floor.value)}H${width - 10}`}
                    stroke={colors["muted-foreground"]}
                    strokeWidth={1.5}
                    strokeDasharray="6 4"
                  />
                  <SvgText
                    {...regular}
                    x={8}
                    y={Y(floor.value) - 7}
                    fill={colors["muted-foreground"]}
                  >
                    {floor.label}
                  </SvgText>
                </G>
              )}
              {past.length > 1 && (
                <Path
                  d={line(past)}
                  fill="none"
                  stroke={colors.trail}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {ahead.length > 1 && (
                <Path
                  d={line(ahead)}
                  fill="none"
                  stroke={colors.trail}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeDasharray="0.1 5"
                />
              )}
              {chosen && (
                <Path
                  d={`M${chosen.cx} ${chosen.cy}V${height - 24}`}
                  stroke={colors["muted-foreground"]}
                  strokeWidth={1}
                />
              )}
              {placed.map((point, index) => {
                const { cx, cy, mark, note } = point;
                const labelY =
                  point.below || labelBelow(places, index)
                    ? cy + 24
                    : cy - (note ? 30 : 15);
                const anchor =
                  cx < 56 ? "start" : cx > width - 56 ? "end" : "middle";
                const textX =
                  cx < 56 ? Math.max(8, cx - 6) : Math.min(cx, width);
                return (
                  <G key={index}>
                    {mark === "today" ? (
                      <Circle
                        cx={cx}
                        cy={cy}
                        r={7}
                        fill={colors.today}
                        stroke={colors.card}
                        strokeWidth={2.5}
                      />
                    ) : mark ? (
                      <Circle
                        cx={cx}
                        cy={cy}
                        r={4}
                        fill={mark === "plan" ? colors.card : colors.trail}
                        stroke={mark === "plan" ? colors.trail : colors.card}
                        strokeWidth={mark === "plan" ? 2 : 1.5}
                      />
                    ) : null}
                    {point.label && (
                      <SvgText
                        x={textX}
                        y={labelY}
                        textAnchor={anchor}
                        fontFamily={face("semibold")}
                        fontSize={13}
                        fill={colors.foreground}
                      >
                        {point.label}
                      </SvgText>
                    )}
                    {note && (
                      <SvgText
                        {...regular}
                        x={textX}
                        y={labelY + 15}
                        textAnchor={anchor}
                        fill={colors["muted-foreground"]}
                      >
                        {note}
                      </SvgText>
                    )}
                  </G>
                );
              })}
              {chosen && (
                <Circle
                  cx={chosen.cx}
                  cy={chosen.cy}
                  r={chosen.mark === "today" ? 11 : 8}
                  fill="none"
                  stroke={colors.foreground}
                  strokeWidth={2}
                />
              )}
            </Svg>
          </View>
        </GestureDetector>
      )}
      {chosen?.detail && (
        <TrailBubble
          detail={chosen.detail}
          x={chosen.cx}
          width={width}
          place={
            chosen.cy < height / 2
              ? { top: chosen.cy + 16 }
              : { bottom: height - chosen.cy + 16 }
          }
        />
      )}
    </View>
  );
}

function TrailBubble({
  detail,
  x,
  width,
  place,
}: {
  detail: TrailDetail;
  x: number;
  width: number;
  place: { top: number } | { bottom: number };
}) {
  const colors = useColors();
  const size = Math.min(260, width);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.bubble,
        place,
        {
          width: size,
          // It slides from one end of the chart to the other, so it never leaves it.
          left: (x / Math.max(width, 1)) * (width - size),
          backgroundColor: colors.card,
          borderColor: colors.input,
        },
      ]}
    >
      <Text size="small" weight="semibold">
        {detail.title}
      </Text>
      <View style={styles.pair}>
        <Text size="small" tone="muted-foreground">
          {detail.label}
        </Text>
        <Text size="small" weight="semibold">
          {detail.value}
        </Text>
      </View>
      {detail.events?.map((event, index) => (
        <View key={index} style={styles.pair}>
          <Text size="small" numberOfLines={1} style={{ flex: 1 }}>
            {event.name}
          </Text>
          <Text size="small">{event.value}</Text>
        </View>
      ))}
      {detail.more && (
        <Text size="small" tone="muted-foreground">
          {detail.more}
        </Text>
      )}
    </View>
  );
}

export interface Column {
  key: string;
  label: string;
  values: readonly string[];
  /** Read in place of the drawing. */
  name: string;
  href?: string;
  current?: boolean;
  /** Expected: only its outline. */
  planned?: boolean;
  /** The one column in violet, such as the open invoice. */
  highlight?: boolean;
}

/** Few periods side by side, on one scale from zero. Amounts only become heights. */
export function ColumnsChart({
  columns,
  fills,
  label,
  height = 200,
  scale = true,
  barWidth = 14,
  onSelect,
}: {
  columns: readonly Column[];
  fills: readonly ColorToken[];
  label: string;
  height?: number;
  /** Writes the axis. */
  scale?: boolean;
  barWidth?: number;
  onSelect?: (key: string) => void;
}) {
  const t = useTranslations("Common");
  const locale = useLocale();
  const colors = useColors();
  const router = useRouter();
  const { hidden } = usePreferences();
  const [width, onLayout] = useBox();
  const numbers = columns.map((column) =>
    column.values.map((value) => Math.max(Number(value), 0)),
  );
  const marks = axisMarks(Math.max(0, ...numbers.flat()));
  const top = scale ? marks.at(-1)! : Math.max(1, ...numbers.flat());
  const left = scale ? 46 : 2;
  const inner = height - 32;
  const slot = (width - left - 2) / Math.max(columns.length, 1);
  const bar = Math.min(
    barWidth,
    Math.max(4, (slot - 4 - (fills.length - 1) * 2) / fills.length),
  );
  const group = fills.length * bar + (fills.length - 1) * 2;
  const compact = (value: number) =>
    withMinusSign(
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value),
    );
  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <Svg
          width={width}
          height={height}
          accessible
          accessibilityRole="image"
          accessibilityLabel={hidden ? t("chartHidden") : label}
        >
          {scale &&
            marks.map((mark) => {
              const y = 8 + inner - (mark / (top || 1)) * inner;
              return (
                <G key={mark}>
                  <Path d={`M${left} ${y}H${width}`} stroke={colors.divider} />
                  {!hidden && (
                    <SvgText
                      {...regular}
                      x={left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill={colors["muted-foreground"]}
                    >
                      {compact(mark)}
                    </SvgText>
                  )}
                </G>
              );
            })}
          {columns.map((column, index) => {
            const center = left + slot * (index + 0.5);
            return (
              <G key={column.key}>
                {column.highlight && (
                  <Rect
                    x={left + slot * index + 1}
                    y={0}
                    width={slot - 2}
                    height={height}
                    rx={6}
                    fill={colors["primary-soft"]}
                  />
                )}
                {!hidden &&
                  numbers[index]!.map((value, at) => {
                    if (!value) return null;
                    const size = Math.max(2, (value / (top || 1)) * inner);
                    const inset = column.planned ? 1 : 0;
                    const color =
                      colors[column.highlight ? "today" : fills[at]!];
                    return (
                      <Rect
                        key={at}
                        x={center - group / 2 + at * (bar + 2) + inset}
                        y={8 + inner - size + inset}
                        width={bar - inset * 2}
                        height={Math.max(1, size - inset)}
                        rx={3}
                        fill={column.planned ? "none" : color}
                        stroke={column.planned ? color : "none"}
                        strokeWidth={column.planned ? 2 : 0}
                      />
                    );
                  })}
                {(slot >= 24 ||
                  index % 2 === columns.length % 2 ||
                  column.current) && (
                  <SvgText
                    x={center}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize={12}
                    fontFamily={face(column.current ? "semibold" : "regular")}
                    fill={
                      colors[column.current ? "foreground" : "muted-foreground"]
                    }
                  >
                    {column.label}
                  </SvgText>
                )}
              </G>
            );
          })}
        </Svg>
      )}
      {columns.some((column) => column.href || onSelect) && (
        <View style={[styles.targets, { left }]}>
          {columns.map((column) => (
            <Pressable
              key={column.key}
              accessibilityRole={onSelect ? "button" : "link"}
              accessibilityState={{ selected: !!column.current }}
              accessibilityLabel={hidden ? column.label : column.name}
              onPress={() =>
                onSelect
                  ? onSelect(column.key)
                  : column.href && router.push(appPath(column.href))
              }
              style={({ pressed }) => ({
                flex: 1,
                borderRadius: radii.md,
                backgroundColor: pressed
                  ? `${colors.foreground}14`
                  : "transparent",
              })}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export interface SharePart {
  key: string;
  /** Percent of the bar, calculated by the read model. */
  share: number;
  tone: ColorToken;
  /** Expected, not yet happened: only the outline. */
  planned?: boolean;
}
/** Same step for the same position in a list; from the fourth on, the lightest. */
export const stepTone = (index: number): ColorToken =>
  (["data-1", "data-2", "data-3", "data-4"] as const)[Math.min(index, 3)]!;

function Part({ share, tone, planned }: Omit<SharePart, "key">) {
  const colors = useColors();
  const still = useReducedMotion();
  const size = useSharedValue(still ? share : 0);
  useEffect(() => {
    size.value = still
      ? share
      : withTiming(share, {
          duration: motion.durations.settle,
          easing: Easing.bezier(...motion.curves.enter),
        });
  }, [share, size, still]);
  const style = useAnimatedStyle(() => ({ width: `${size.value}%` }));
  return (
    <Animated.View
      style={[
        style,
        { minWidth: 4, height: "100%", flexShrink: 1 },
        planned
          ? {
              borderWidth: 2,
              borderColor: colors[tone],
              backgroundColor: colors.card,
            }
          : { backgroundColor: colors[tone] },
      ]}
    />
  );
}

/** A whole and its parts in one bar. Each part is written beside it, so it says nothing by itself. */
export function ShareBar({
  parts,
  size = "md",
  marker,
}: {
  parts: readonly SharePart[];
  size?: "sm" | "md" | "lg" | "xl";
  /** A place on the bar, in percent, such as today within the month. */
  marker?: number;
}) {
  const colors = useColors();
  const { hidden } = usePreferences();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          height: { sm: 6, md: 10, lg: 14, xl: 20 }[size],
          flexDirection: "row",
          gap: 2,
          overflow: "hidden",
          borderRadius: 3,
          backgroundColor: colors.track,
          borderWidth: colors.outline === "transparent" ? 0 : 1,
          borderColor: colors.outline,
        }}
      >
        {!hidden &&
          parts
            .filter((part) => part.share > 0)
            .map(({ key, ...part }) => <Part key={key} {...part} />)}
      </View>
      {marker !== undefined && !hidden && (
        <View
          style={{
            position: "absolute",
            top: -4,
            bottom: -4,
            width: 2,
            left: `${marker}%`,
            backgroundColor: colors.foreground,
          }}
        />
      )}
    </View>
  );
}

/** The mark that ties a written value to its part of the bar. */
export function ShareMark({
  tone,
  planned = false,
}: {
  tone: ColorToken;
  planned?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={{
        width: 12,
        height: 12,
        borderRadius: 3,
        borderWidth: planned ? 2 : 0,
        borderColor: colors[tone],
        backgroundColor: planned ? "transparent" : colors[tone],
      }}
    />
  );
}
export function Legend({
  items,
}: {
  items: readonly { tone: ColorToken; planned?: boolean; label: ReactNode }[];
}) {
  return (
    <View style={styles.legend}>
      {items.map((item, index) => (
        <View key={index} style={styles.legendItem}>
          <ShareMark tone={item.tone} planned={item.planned} />
          <Text size="small" tone="muted-foreground">
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export type DotState = "done" | "plan" | "today" | "late";
/** Full happened, hollow is expected, violet is where one is. The text beside it says the same. */
export function StateDot({
  state,
  size = 10,
}: {
  state: DotState;
  size?: number;
}) {
  const colors = useColors();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: {
          done: colors.trail,
          plan: colors.card,
          today: colors.today,
          late: colors.danger,
        }[state],
        borderWidth: state === "plan" ? 2 : 0,
        borderColor: colors.trail,
      }}
    />
  );
}

/** From nothing to the goal: the solid part is saved, the dotted one is what is missing. */
export function GoalTrail({
  percent,
  expected,
  label,
}: {
  percent: number;
  expected?: number | null;
  label: string;
}) {
  const colors = useColors();
  const { hidden } = usePreferences();
  const [width, onLayout] = useBox();
  const within = (value: number) => Math.min(Math.max(value, 0), 100);
  const saved = within(percent);
  const at = (value: number) => 1 + (value / 100) * Math.max(0, width - 16);
  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={
        hidden ? undefined : { min: 0, max: 100, now: Math.round(saved) }
      }
      style={{ height: 16 }}
    >
      {width > 0 && (
        <Svg width={width} height={16}>
          <Path
            d={`M2 8H${width - 10}`}
            stroke={colors.trail}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="0.1 6"
          />
          {!hidden && (
            <Rect
              x={0}
              y={5}
              height={6}
              rx={3}
              width={Math.max(8, at(saved))}
              fill={colors.trail}
            />
          )}
          {!hidden && typeof expected === "number" && (
            <Rect
              x={at(within(expected))}
              y={0}
              width={2}
              height={16}
              fill={colors["muted-foreground"]}
            />
          )}
          <Circle
            cx={width - 8}
            cy={8}
            r={5.5}
            stroke={colors.today}
            strokeWidth={3}
            fill={!hidden && saved >= 100 ? colors.today : colors.card}
          />
        </Svg>
      )}
    </View>
  );
}

export interface TimelineItem {
  key: string;
  date: string;
  title: string;
  note?: ReactNode;
  value?: ReactNode;
  lead?: ReactNode;
  href?: string;
  onPress?: () => void;
  state?: DotState;
  accessibilityLabel?: string;
}
/** Dates in the order they come, on the same line as the trail. A day is written once. */
export function Timeline({ items }: { items: readonly TimelineItem[] }) {
  const format = useFormatter();
  const router = useRouter();
  const colors = useColors();
  const part = (date: string, options: { day?: "numeric"; month?: "short" }) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  return (
    <View>
      {items.map((item, index) => {
        const last = index === items.length - 1;
        const before = items[index - 1]?.date;
        const state = item.state ?? "plan";
        const press =
          item.onPress ??
          (item.href ? () => router.push(appPath(item.href!)) : undefined);
        return (
          <Pressable
            key={item.key}
            disabled={!press}
            accessible
            accessibilityRole={press ? "button" : undefined}
            accessibilityLabel={item.accessibilityLabel}
            onPress={press}
            style={({ pressed }) => [
              styles.moment,
              pressed && { opacity: 0.6 },
            ]}
          >
            <View style={styles.date}>
              {before !== item.date && (
                <>
                  <Text size="heading" weight="semibold">
                    {part(item.date, { day: "numeric" })}
                  </Text>
                  {before?.slice(0, 7) !== item.date.slice(0, 7) && (
                    <Text size="caption" tone="muted-foreground">
                      {part(item.date, { month: "short" }).replace(".", "")}
                    </Text>
                  )}
                </>
              )}
            </View>
            <View style={styles.rail}>
              {!last && (
                // Drawn, not a border: iOS turns a dotted border into a solid one at some heights.
                <View style={styles.line}>
                  <Svg width="2" height="100%">
                    <Line
                      x1={1}
                      x2={1}
                      y1={0}
                      y2="100%"
                      stroke={colors.trail}
                      strokeWidth={2}
                      strokeDasharray={state === "done" ? undefined : "2 2"}
                    />
                  </Svg>
                </View>
              )}
              <StateDot state={state} size={12} />
            </View>
            <View
              style={[
                styles.momentBody,
                !last && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.divider,
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={styles.momentTitle}>
                  {item.lead}
                  <Text
                    weight="medium"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {item.title}
                  </Text>
                </View>
                {typeof item.note === "string" ? (
                  <Text size="small" tone="muted-foreground" numberOfLines={1}>
                    {item.note}
                  </Text>
                ) : (
                  item.note
                )}
              </View>
              {item.value}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    position: "absolute",
    zIndex: 20,
    paddingHorizontal: spacing[3],
    paddingVertical: 10,
    gap: 2,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  pair: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing[4],
  },
  targets: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    flexDirection: "row",
  },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  moment: { flexDirection: "row", gap: spacing[2] },
  date: { width: 30, alignItems: "flex-end", paddingTop: 10 },
  rail: { width: 14, alignItems: "center", paddingTop: 15 },
  line: {
    position: "absolute",
    top: 24,
    bottom: -18,
    width: 2,
  },
  momentBody: {
    flex: 1,
    minHeight: 58,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  momentTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
});

import { useState, type ReactNode, type Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Svg, { Circle, G, Line, Path } from "react-native-svg";
import { radii, spacing } from "@/design/tokens";
import type { InputRef } from "~/forms/fields";
import { useColors } from "~/ui/preferences";
import { face, Text } from "~/ui/text";
import type { StopState } from "./stops";

/** Width of the line, room of its column and height of the bend that brings it from the edge. */
const thickness = 4;
const column = 28;
const bend = 100;
/** From the end of the night to the first field; the line crosses it. */
export const top = spacing[8] + spacing[2];

/** From the edge of the screen, over the night, down to the column of the stops. */
export function TrailBend({ width, left }: { width: number; left: number }) {
  const colors = useColors();
  const x = left + column / 2;
  const crest = Math.max(x + 60, width - 112);
  return (
    <Svg
      aria-hidden
      width={width}
      height={bend}
      style={{ marginTop: spacing[4] }}
    >
      <Path
        d={`M${width + thickness} 4 C${width - 50} 4 ${crest + 54} 50 ${crest} 50 H${x + 50} C${x + 18} 50 ${x} 68 ${x} ${bend}`}
        stroke={colors.primary}
        strokeWidth={thickness}
        fill="none"
      />
    </Svg>
  );
}

export interface Stop {
  key: string;
  /** Without one, the line only passes by. */
  state?: StopState;
  /** What comes before it is over. */
  apart?: boolean;
  content: ReactNode;
}

/**
 * The way in: a stop for each thing to type, and the button at the end. The line is full until
 * where one is and dotted ahead. Decorative: the fields and the button say the same.
 */
export function Stops({ stops }: { stops: readonly Stop[] }) {
  const colors = useColors();
  /** Where the middle of each one came to be, whatever the size of the letters. */
  const [middles, setMiddles] = useState<Record<string, number>>({});
  const x = column / 2;
  const marks = stops.flatMap(({ key, state }) => {
    const y = middles[key];
    return state && y !== undefined ? [{ key, state, y }] : [];
  });
  const last = marks.at(-1);
  return (
    <View style={{ gap: spacing[3] }}>
      <Svg
        aria-hidden
        width={column}
        height={(last?.y ?? 0) + top + column}
        style={{ position: "absolute", left: 0, top: -top }}
      >
        <G y={top} stroke={colors.trail} strokeWidth={thickness}>
          {marks.map(({ key, state, y }, index) => (
            // Another line, not the same one changed: the native side keeps the old dots.
            <Line
              key={`${key}:${state}`}
              x1={x}
              x2={x}
              y1={marks[index - 1]?.y ?? -top}
              y2={y}
              strokeLinecap={state === "plan" ? "round" : "butt"}
              strokeDasharray={state === "plan" ? [0.1, 9] : undefined}
            />
          ))}
          {marks.map(({ key, state, y }) => (
            <Circle
              key={key}
              cx={x}
              cy={y}
              r={key === last?.key ? 10 : 8}
              stroke={state === "today" ? colors.today : colors.trail}
              fill={
                state === "today"
                  ? colors.today
                  : state === "done"
                    ? colors.trail
                    : colors.background
              }
            />
          ))}
        </G>
      </Svg>
      {stops.map(({ key, apart, content }) => (
        <View
          key={key}
          style={{
            marginLeft: column + spacing[4],
            marginTop: apart ? spacing[2] : 0,
          }}
          onLayout={({ nativeEvent: { layout } }) => {
            const middle = layout.y + layout.height / 2;
            setMiddles((known) =>
              known[key] === middle ? known : { ...known, [key]: middle },
            );
          }}
        >
          {content}
        </View>
      ))}
    </View>
  );
}

/** A field with its name inside, over what is typed. */
export function AccessField({
  label,
  inputRef,
  ...props
}: Omit<TextInputProps, "style" | "onFocus" | "onBlur"> & {
  label: string;
  inputRef?: Ref<InputRef>;
}) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.field,
        {
          backgroundColor: colors.card,
          borderColor: focused ? colors.ring : colors.input,
        },
      ]}
    >
      <Text
        size="small"
        tone="muted-foreground"
        aria-hidden
        pointerEvents="none"
        style={styles.name}
      >
        {label}
      </Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        selectionColor={colors.primary}
        maxFontSizeMultiplier={1.6}
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: colors.foreground }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderWidth: 2,
    borderRadius: radii.xl,
    borderCurve: "continuous",
    minHeight: 60,
  },
  // The input fills the box, so that touching the name also types.
  name: { position: "absolute", left: spacing[4], top: 7 },
  input: {
    flex: 1,
    paddingHorizontal: spacing[4],
    paddingTop: 26,
    paddingBottom: 6,
    fontFamily: face("medium"),
    fontSize: 17,
  },
});

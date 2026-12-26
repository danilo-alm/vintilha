/**
 * How every chart draws its axes. The room for the labels is inside the drawing: the first and the
 * last label of a line stay whole, whatever the width, and never touch the value beside them.
 */
export const chartTick = { fill: "var(--muted-foreground)", fontSize: 12 };
const line = { stroke: "var(--divider)" };

export const chartMargin = { top: 8, right: 4, left: 0, bottom: 0 };

/** Months or days under bars: a little room, since a band is already half a bar away from the edges. */
export const bandAxis = {
  tick: chartTick,
  tickLine: false,
  axisLine: line,
  tickMargin: 8,
  height: 32,
  padding: { left: 12, right: 12 },
} as const;

/** Months or days under a line: half a label of padding at each end, and one steady step that keeps the last. */
export const lineAxis = {
  ...bandAxis,
  padding: { left: 24, right: 24 },
  minTickGap: 12,
  interval: "equidistantPreserveEnd",
} as const;

export const valueAxis = {
  width: 56,
  tick: chartTick,
  tickLine: false,
  axisLine: false,
} as const;

/**
 * The exact values of a chart, for assistive technology. With a keyboard they appear while one of
 * their links has the focus, so nobody walks through links that are not on the screen.
 */
export const chartValues =
  "sr-only focus-within:not-sr-only focus-within:mt-2 focus-within:block";

/**
 * For a chart whose points are clicked. By default the pointer is only read on the next frame, and a
 * tap, which moves and clicks at once, would arrive without a point.
 */
export const clickableChart = {
  className: "cursor-pointer",
  throttledEvents: [],
};

/** The point of the band that was clicked: a short bar, or none, answers like a tall one. */
export function pickedPoint<T>(
  points: readonly T[],
  state: { activeTooltipIndex?: number | string | null },
): T | undefined {
  const index = state.activeTooltipIndex;
  return index === null || index === undefined || index === ""
    ? undefined
    : points[Number(index)];
}

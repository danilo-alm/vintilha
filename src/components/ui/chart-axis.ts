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

/** Drawing coordinates only: amounts become a height here and never come back as an amount. */
export interface TrailPoint {
  /** 0 at the start of the drawing, 1 at its end. */
  x: number;
  y: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The line of a balance. Each change is one soft step on its day, because a balance does not slide
 * from one value to another. A change under 3 px glides over the whole gap, or the line would show
 * tiny teeth. `smooth` joins readings taken at intervals, where nothing is known in between.
 */
export function trailPath(points: readonly TrailPoint[], smooth = false) {
  return points
    .map((point, index) => {
      const x = round(point.x);
      const y = round(point.y);
      if (!index) return `M${x} ${y}`;
      const before = points[index - 1]!;
      const fromY = round(before.y);
      const change = Math.abs(y - fromY);
      if (smooth || change < 0.05) return `L${x} ${y}`;
      const gap = x - round(before.x);
      const width =
        change < 3 ? gap : Math.min(gap, Math.max(9, Math.min(16, change / 4)));
      const start = round(x - width);
      const middle = round(x - width / 2);
      return `${width < gap ? `L${start} ${fromY}` : ""}C${middle} ${fromY} ${middle} ${y} ${x} ${y}`;
    })
    .join("");
}

/** Marks of a value axis: `count` equal steps of a round size that hold the largest value. */
export function axisMarks(largest: number, count = 3) {
  if (!(largest > 0)) return [0];
  const raw = largest / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((size) => size * power >= raw)! *
    power;
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

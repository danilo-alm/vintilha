import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { trailPath } from "@/lib/trail-path";
import spaces from "./captures.json";
import styles from "./landing.module.css";

interface Step {
  /** Pixels from the phone. */
  away: number;
  /** Pixels above the height at which the line meets the phone. */
  up: number;
  /** An event of any month, by its key in `Landing.events`. */
  event?: string;
}
/** An everyday month on both sides of the phone, closest to it last on the left and first on the right. */
const past: Step[] = [
  { away: 1400, up: 62 },
  { away: 1130, up: 20 },
  { away: 900, up: 20 },
  { away: 700, up: -34, event: "groceries" },
  { away: 480, up: -34 },
  { away: 440, up: 66, event: "salary" },
  { away: 170, up: 0, event: "invoice" },
  { away: 0, up: 0 },
];
const ahead: Step[] = [
  { away: 0, up: 0 },
  { away: 76, up: 84, event: "salary" },
  { away: 196, up: 26, event: "rent" },
  { away: 330, up: 26 },
  { away: 420, up: -10 },
  { away: 1100, up: -10 },
];
/** Room for the highest step and its name, above the height of the phone's line. */
const top = 130;
const height = 210;

/**
 * The balance line of the screen inside `children`, carried on to both edges of the window: solid up
 * to the phone, dotted after it. The heights come from the capture, so the drawing meets the chart in
 * every language and theme. Decorative: the screen's description has its figures.
 */
export function HeroTrail({
  locale,
  names,
  children,
}: {
  locale: string;
  names: Record<string, string>;
  children: ReactNode;
}) {
  const language = locale === "en" ? "en" : "pt-BR";
  return (
    <div className="relative">
      {(["light", "dark"] as const).map((theme) => {
        const [, , start, end] = (
          spaces as unknown as Record<string, [number, number, number, number]>
        )[`home-${language}-${theme}-phone`]!;
        return (
          <div
            key={theme}
            aria-hidden="true"
            data-hero-trail={theme}
            className={cn(
              // The frame of the phone is 8 px on every side, and its edge 1.
              "pointer-events-none absolute inset-[9px]",
              theme === "light" ? "dark:hidden" : "hidden dark:block",
            )}
          >
            <Side steps={past} at={start} names={names} side="past" />
            <Side steps={ahead} at={end} names={names} side="ahead" />
          </div>
        );
      })}
      <div className="relative">{children}</div>
    </div>
  );
}

function Side({
  steps,
  at,
  names,
  side,
}: {
  steps: Step[];
  /** Part of the screen's height where the line meets it. */
  at: number;
  names: Record<string, string>;
  side: "past" | "ahead";
}) {
  const width = Math.max(...steps.map((step) => step.away));
  const placed = steps.map((step, index) => ({
    ...step,
    falls: step.up < (steps[index - 1]?.up ?? 0),
    x: side === "past" ? width - step.away : step.away,
    y: top - step.up,
  }));
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ top: `calc(${at * 100}% - ${top}px)` }}
      className={cn(
        "absolute max-w-none overflow-visible",
        side === "past" ? "right-full" : "left-full",
        styles[side],
      )}
    >
      <path
        d={trailPath(placed)}
        fill="none"
        className="stroke-trail"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={side === "ahead" ? "0.1 6.5" : undefined}
      />
      {placed
        .filter((step) => step.event)
        .map(({ x, y, event, falls }) => (
          // Below 1280 px there is no room beside the screen for a name.
          <g key={event} className="max-xl:hidden">
            <circle
              cx={x}
              cy={y}
              r={5.5}
              strokeWidth={2.5}
              className={
                side === "past"
                  ? "fill-trail stroke-band"
                  : "fill-band stroke-trail"
              }
            />
            <text
              x={x}
              // On the side the line does not come from.
              y={falls ? y + 28 : y - 18}
              textAnchor="middle"
              className="fill-foreground font-sans text-[15px] font-medium"
            >
              {names[event!]}
            </text>
          </g>
        ))}
    </svg>
  );
}

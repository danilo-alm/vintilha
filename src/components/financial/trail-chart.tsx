"use client";
import { useId } from "react";
import { useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { trailPath } from "@/lib/trail-path";
import { useWidth } from "@/lib/use-width";
import { cn } from "@/lib/utils";

export interface TrailMark {
  /** Place from 0, the start of the period, to 1, its end. */
  x: number;
  /** Exact amount; it only becomes a height. */
  value: string;
  /** What is drawn on the line: nothing, a fact, something expected, or where one is. */
  mark?: "done" | "plan" | "today";
  label?: string;
  /** Second line of the label, such as the amount. */
  note?: string;
  /** Under the line, when there is no room over it. */
  below?: boolean;
  /** Written only where there is room: its second line, or all of it. */
  wide?: "note" | "all";
}

const text = "font-sans text-[13px]";

/**
 * The trail: a balance through time. The solid line happened, the dotted one is expected, and the
 * violet dot is where one is. Decorative for a screen reader beyond `label`: the page writes the
 * amounts next to it.
 */
export function TrailChart({
  points: given,
  axis,
  label,
  height,
  phoneHeight = height,
  zero = false,
  smooth = false,
  floor,
  className,
}: {
  points: readonly TrailMark[];
  /** `wide` marks only show where there is room. */
  axis: readonly { x: number; text: string; wide?: boolean }[];
  label: string;
  height: number;
  phoneHeight?: number;
  /** Counts from zero and fills what is under the line. */
  zero?: boolean;
  smooth?: boolean;
  /** A level that matters, such as what goals keep. */
  floor?: { value: string; label: string };
  className?: string;
}) {
  const t = useTranslations("Common");
  const { hidden } = useFinancialPrivacy();
  const [box, width] = useWidth<HTMLDivElement>(326);
  const fade = useId();
  const narrow = width < 480;
  const h = narrow ? phoneHeight : height;
  const points = narrow
    ? given.map((point) => ({
        ...point,
        label: point.wide === "all" ? undefined : point.label,
        note: point.wide ? undefined : point.note,
      }))
    : given;
  const labelled = points.some((point) => point.label && !point.below);
  const noted = points.some((point) => point.note && !point.below);
  const top = noted ? 40 : labelled ? 30 : 14;
  const bottom = 24;
  const left = 8;
  const right = 10;
  if (hidden)
    return (
      <div ref={box} className={cn("min-w-0", className)}>
        <svg
          role="img"
          aria-label={t("chartHidden")}
          width={width}
          height={h}
          viewBox={`0 0 ${width} ${h}`}
          className="block max-w-full"
        >
          <path
            d={`M${left} ${h / 2}H${width - right}`}
            className="stroke-divider"
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray="1 12"
          />
          <circle cx={width - right} cy={h / 2} r={7} className="fill-today" />
        </svg>
      </div>
    );
  const amounts = [
    ...points.map((point) => Number(point.value)),
    ...(floor ? [Number(floor.value)] : []),
    ...(zero ? [0] : []),
  ];
  const low = Math.min(...amounts);
  const span = Math.max(...amounts) - low || 1;
  const X = (x: number) => left + x * (width - left - right);
  const Y = (value: string | number) =>
    top + (1 - (Number(value) - low) / span) * (h - top - bottom);
  const placed = points.map((point) => ({
    ...point,
    cx: X(point.x),
    cy: Y(point.value),
  }));
  const line = (list: typeof placed) =>
    trailPath(
      list.map(({ cx, cy }) => ({ x: cx, y: cy })),
      smooth,
    );
  const now = points.findIndex((point) => point.mark === "today");
  const past = now < 0 ? placed : placed.slice(0, now + 1);
  const ahead = now < 0 ? [] : placed.slice(now);
  const base = Y(zero ? 0 : low);
  return (
    <div
      ref={box}
      data-chart-graphic="trail"
      className={cn("min-w-0", className)}
    >
      <svg
        role="img"
        aria-label={label}
        width={width}
        height={h}
        viewBox={`0 0 ${width} ${h}`}
        className="block max-w-full overflow-visible"
      >
        {axis
          .filter(
            (mark) =>
              !narrow || (!mark.wide && (mark.x < 0.72 || mark.x >= 0.98)),
          )
          .map((mark) => (
            <text
              key={`${mark.x}-${mark.text}`}
              x={X(mark.x)}
              y={h - 5}
              textAnchor={
                mark.x <= 0.02 ? "start" : mark.x >= 0.98 ? "end" : "middle"
              }
              className="fill-muted-foreground font-sans text-xs"
            >
              {mark.text}
            </text>
          ))}
        {zero && (
          <>
            <defs>
              <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--trail)" stopOpacity="0.3" />
                <stop offset="1" stopColor="var(--trail)" stopOpacity="0.04" />
              </linearGradient>
            </defs>
            {past.length > 1 && (
              <path
                d={`${line(past)}V${base}H${past[0]!.cx}Z`}
                fill={`url(#${fade})`}
              />
            )}
            <path
              d={`M${left} ${base}H${width - right}`}
              className="stroke-divider"
            />
          </>
        )}
        {floor && (
          <>
            <path
              d={`M${left} ${Y(floor.value)}H${width - right}`}
              className="stroke-muted-foreground"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text
              x={left}
              y={Y(floor.value) - 7}
              className="fill-muted-foreground font-sans text-xs"
            >
              {floor.label}
            </text>
          </>
        )}
        {past.length > 1 && (
          <path
            data-trail="done"
            d={line(past)}
            fill="none"
            className="stroke-trail"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {ahead.length > 1 && (
          <path
            data-trail="plan"
            d={line(ahead)}
            fill="none"
            className="stroke-trail"
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="0.1 5"
          />
        )}
        {placed.map((point, index) => {
          const { cx, cy, mark, note } = point;
          const labelY = point.below ? cy + 24 : cy - (note ? 30 : 15);
          const anchor = cx < 56 ? "start" : cx > width - 56 ? "end" : "middle";
          const textX = cx < 56 ? Math.max(left, cx - 6) : Math.min(cx, width);
          return (
            <g key={index}>
              {mark === "today" ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={7}
                  className="fill-today stroke-card"
                  strokeWidth={2.5}
                />
              ) : mark ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={4}
                  className={
                    mark === "plan"
                      ? "fill-card stroke-trail"
                      : "fill-trail stroke-card"
                  }
                  strokeWidth={mark === "plan" ? 2 : 1.5}
                />
              ) : null}
              {point.label && (
                <text
                  x={textX}
                  y={labelY}
                  textAnchor={anchor}
                  className={cn(text, "fill-foreground font-semibold")}
                >
                  {point.label}
                </text>
              )}
              {note && (
                <text
                  x={textX}
                  y={labelY + 15}
                  textAnchor={anchor}
                  className="fill-muted-foreground font-sans text-xs"
                >
                  {note}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

"use client";
import {
  useEffect,
  useId,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { fieldPanel } from "@/components/ui/field-styles";
import { labelBelow, nearestPoint, trailPath } from "@/lib/trail-path";
import { useWidth } from "@/lib/use-width";
import { cn } from "@/lib/utils";

/** What a point says when one looks at it, already written in the language of the person. */
export interface TrailDetail {
  /** The day, or the period that it closes. */
  title: string;
  /** What the value is, such as an expected balance. */
  label: string;
  value: string;
  /** What moved the balance there, with signed amounts. */
  events?: readonly { name: string; value: string }[];
  /** How many events are not written. */
  more?: string;
  /** All of it in one sentence, for a screen reader. */
  text: string;
}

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
  detail?: TrailDetail;
}

const text = "font-sans text-[13px]";

/**
 * The trail: a balance through time. The solid line happened, the dotted one is expected, and the
 * violet dot is where one is. Points with a `detail` answer to the mouse, to touch and to the
 * arrow keys with their day, their balance and what moved it.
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
  const trail = useTranslations("Trail");
  const { hidden } = useFinancialPrivacy();
  const [box, width] = useWidth<HTMLDivElement>(326);
  const fade = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const open = picked !== null;
  useEffect(() => {
    if (!open) return;
    // On touch the detail stays after the finger leaves, until a touch anywhere else.
    const dismiss = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setPicked(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open, box]);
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
  const places = placed.map(({ cx, cy }) => ({ x: cx, y: cy }));
  const line = (list: typeof placed) =>
    trailPath(
      list.map(({ cx, cy }) => ({ x: cx, y: cy })),
      smooth,
    );
  const now = points.findIndex((point) => point.mark === "today");
  const past = now < 0 ? placed : placed.slice(0, now + 1);
  const ahead = now < 0 ? [] : placed.slice(now);
  const base = Y(zero ? 0 : low);
  const explained = placed.filter((point) => point.detail);
  const start = Math.max(
    0,
    explained.findIndex((point) => point.mark === "today"),
  );
  const chosen = picked === null ? undefined : explained[picked];
  const current = chosen ?? explained[start];
  const pick = (event: ReactPointerEvent<HTMLElement>) => {
    const area = event.currentTarget.getBoundingClientRect();
    setPicked(
      nearestPoint(
        explained.map(({ cx, cy, mark }) => ({ x: cx, y: cy, mark })),
        { x: event.clientX - area.left, y: event.clientY - area.top },
      ),
    );
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const now = picked ?? start;
    const end = explained.length - 1;
    const next = {
      ArrowRight: Math.min(end, now + 1),
      ArrowUp: Math.min(end, now + 1),
      ArrowLeft: Math.max(0, now - 1),
      ArrowDown: Math.max(0, now - 1),
      Home: 0,
      End: end,
      Escape: null,
    }[event.key];
    if (next === undefined || (next === null && picked === null)) return;
    event.preventDefault();
    setPicked(next);
  };
  return (
    <div
      ref={box}
      data-chart-graphic="trail"
      className={cn("relative min-w-0", className)}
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
        {chosen && (
          <path
            d={`M${chosen.cx} ${chosen.cy}V${h - bottom}`}
            className="stroke-muted-foreground"
            strokeWidth={1}
          />
        )}
        {placed.map((point, index) => {
          const { cx, cy, mark, note } = point;
          const labelY =
            point.below || labelBelow(places, index)
              ? cy + 24
              : cy - (note ? 30 : 15);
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
        {chosen && (
          <circle
            cx={chosen.cx}
            cy={chosen.cy}
            r={chosen.mark === "today" ? 11 : 8}
            fill="none"
            className="stroke-foreground"
            strokeWidth={2}
          />
        )}
      </svg>
      {current?.detail && (
        <div
          role="slider"
          tabIndex={0}
          aria-label={trail("explore", { chart: label })}
          aria-valuemin={1}
          aria-valuemax={explained.length}
          aria-valuenow={(picked ?? start) + 1}
          aria-valuetext={current.detail.text}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setPicked(null);
          }}
          onFocus={() => setPicked((now) => now ?? start)}
          onBlur={() => setPicked(null)}
          onKeyDown={onKeyDown}
          className="absolute inset-0 touch-pan-y rounded-lg select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      )}
      {chosen?.detail && (
        <div
          data-trail-detail=""
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute z-20 w-max max-w-[min(18rem,100%)] px-3 py-2.5 text-[13px] leading-[1.125rem]",
            fieldPanel,
          )}
          style={{
            // It slides from one end of the chart to the other, so it never leaves it.
            left: chosen.cx,
            transform: `translateX(${(-100 * chosen.cx) / width}%)`,
            ...(chosen.cy < h / 2
              ? { top: chosen.cy + 16 }
              : { bottom: h - chosen.cy + 16 }),
          }}
        >
          <p className="font-semibold">{chosen.detail.title}</p>
          <p className="mt-0.5 flex items-baseline justify-between gap-4">
            <span className="text-muted-foreground">{chosen.detail.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {chosen.detail.value}
            </span>
          </p>
          {Boolean(chosen.detail.events?.length) && (
            <ul className="mt-1.5 space-y-0.5 border-t border-divider pt-1.5">
              {chosen.detail.events!.map((event, index) => (
                <li
                  key={index}
                  className="flex items-baseline justify-between gap-4"
                >
                  <span className="min-w-0 truncate">{event.name}</span>
                  <span className="shrink-0 tabular-nums">{event.value}</span>
                </li>
              ))}
              {chosen.detail.more && (
                <li className="text-muted-foreground">{chosen.detail.more}</li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

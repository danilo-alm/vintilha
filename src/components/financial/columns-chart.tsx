"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { withMinusSign } from "@/lib/format-money";
import { axisMarks } from "@/lib/trail-path";
import { useWidth } from "@/lib/use-width";
import { cn } from "@/lib/utils";

const fills = {
  trail: "fill-trail stroke-trail",
  income: "fill-chart-income stroke-chart-income",
  expense: "fill-chart-expense stroke-chart-expense",
  today: "fill-today stroke-today",
} as const;

export interface Column {
  key: string;
  /** Short name under the column. */
  label: string;
  values: readonly string[];
  /** Where the records of the column are; the whole slot is the target. */
  href?: string;
  /** Read in place of the drawing: the period and its amounts. */
  name: string;
  current?: boolean;
  /** Expected: only its outline is drawn. */
  planned?: boolean;
  /** The one column in violet, such as the open invoice. */
  highlight?: boolean;
}

/**
 * Few periods side by side, on one scale from zero. Amounts only become heights. `scale` writes the
 * axis; without it each column carries its own rounded value where there is room.
 */
export function ColumnsChart({
  columns,
  fills: series,
  label,
  height,
  phoneHeight = height,
  scale = true,
  barWidth = 14,
  onSelect,
  className,
}: {
  columns: readonly Column[];
  fills: readonly (keyof typeof fills)[];
  label: string;
  height: number;
  phoneHeight?: number;
  scale?: boolean;
  barWidth?: number;
  /** Picks a column in place, instead of following its link. */
  onSelect?: (key: string) => void;
  className?: string;
}) {
  const t = useTranslations("Common");
  const locale = useLocale();
  const { hidden } = useFinancialPrivacy();
  const [box, width] = useWidth<HTMLDivElement>(326);
  const narrow = width < 480;
  const h = narrow ? phoneHeight : height;
  const numbers = columns.map((column) =>
    column.values.map((value) => Math.max(Number(value), 0)),
  );
  const marks = axisMarks(Math.max(0, ...numbers.flat()));
  const top = scale ? marks.at(-1)! : Math.max(1, ...numbers.flat());
  const left = scale ? 46 : 2;
  const written = !scale && !narrow;
  const headroom = scale ? 8 : written ? 26 : 8;
  const bottom = 24;
  const inner = h - headroom - bottom;
  const slot = (width - left - 2) / Math.max(columns.length, 1);
  const bar = Math.min(
    barWidth,
    Math.max(4, (slot - 4 - (series.length - 1) * 2) / series.length),
  );
  const group = series.length * bar + (series.length - 1) * 2;
  const compact = (value: number) =>
    withMinusSign(
      new Intl.NumberFormat(locale, {
        notation: scale ? "compact" : "standard",
        maximumFractionDigits: scale ? 1 : 0,
      }).format(value),
    );
  const everyOther = slot < 24;
  return (
    <div ref={box} className={cn("relative min-w-0", className)}>
      <svg
        role="img"
        aria-label={hidden ? t("chartHidden") : label}
        width={width}
        height={h}
        viewBox={`0 0 ${width} ${h}`}
        className="block max-w-full"
      >
        {scale &&
          marks.map((mark) => {
            const y = headroom + inner - (mark / (top || 1)) * inner;
            return (
              <g key={mark}>
                <path d={`M${left} ${y}H${width}`} className="stroke-divider" />
                {!hidden && (
                  <text
                    x={left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-muted-foreground font-sans text-xs"
                  >
                    {compact(mark)}
                  </text>
                )}
              </g>
            );
          })}
        {columns.map((column, index) => {
          const center = left + slot * (index + 0.5);
          return (
            <g key={column.key}>
              {column.highlight && (
                <rect
                  x={left + slot * index + 1}
                  y={0}
                  width={slot - 2}
                  height={h}
                  rx={6}
                  className="fill-primary-soft"
                />
              )}
              {!hidden &&
                numbers[index]!.map((value, at) => {
                  if (!value) return null;
                  const size = Math.max(2, (value / (top || 1)) * inner);
                  const x = center - group / 2 + at * (bar + 2);
                  const y = headroom + inner - size;
                  const look = fills[column.highlight ? "today" : series[at]!];
                  const inset = column.planned ? 1 : 0;
                  return (
                    <rect
                      key={at}
                      data-column={column.planned ? "plan" : "done"}
                      x={x + inset}
                      y={y + inset}
                      width={bar - inset * 2}
                      height={Math.max(1, size - inset)}
                      rx={3}
                      strokeWidth={column.planned ? 2 : 0}
                      className={cn(look, column.planned && "fill-none")}
                    />
                  );
                })}
              {written && !hidden && numbers[index]![0]! > 0 && (
                <text
                  x={center}
                  y={
                    headroom +
                    inner -
                    (Math.max(...numbers[index]!) / (top || 1)) * inner -
                    7
                  }
                  textAnchor="middle"
                  className={cn(
                    "font-sans text-xs",
                    column.current
                      ? "fill-foreground"
                      : "fill-muted-foreground",
                  )}
                >
                  {compact(numbers[index]![0]!)}
                </text>
              )}
              {(!everyOther ||
                index % 2 === columns.length % 2 ||
                column.current) && (
                <text
                  x={center}
                  y={h - 6}
                  textAnchor="middle"
                  className={cn(
                    "font-sans text-xs",
                    column.current
                      ? "fill-foreground font-semibold"
                      : "fill-muted-foreground",
                  )}
                >
                  {column.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {columns.some((column) => column.href || onSelect) && (
        <ul
          className="absolute inset-y-0 end-0 flex"
          style={{ insetInlineStart: left }}
        >
          {columns.map((column) => {
            const target =
              "absolute inset-0 rounded-md transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
            const name = hidden ? column.label : column.name;
            return (
              <li key={column.key} className="relative min-w-0 flex-1">
                {onSelect ? (
                  <button
                    type="button"
                    aria-label={name}
                    aria-pressed={!!column.current}
                    title={name}
                    onClick={() => onSelect(column.key)}
                    className={target}
                  />
                ) : (
                  column.href && (
                    <Link
                      href={column.href}
                      aria-label={name}
                      aria-current={column.current ? "true" : undefined}
                      title={name}
                      className={target}
                    />
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

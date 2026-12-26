"use client";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";

/** Colors of the parts of a bar. The steps of blue carry no meaning; the others do. */
export const shareFills = {
  trail: "bg-trail",
  today: "bg-today",
  "1": "bg-data-1",
  "2": "bg-data-2",
  "3": "bg-data-3",
  "4": "bg-data-4",
  income: "bg-chart-income",
  expense: "bg-chart-expense",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  muted: "bg-muted-foreground",
} as const;
export type ShareFill = keyof typeof shareFills;

/** What is expected is only an outline, so that it does not depend on hue. */
const outlines: Record<ShareFill, string> = {
  trail: "border-trail",
  today: "border-today",
  "1": "border-data-1",
  "2": "border-data-2",
  "3": "border-data-3",
  "4": "border-data-4",
  income: "border-chart-income",
  expense: "border-chart-expense",
  success: "border-success",
  warning: "border-warning",
  danger: "border-danger",
  muted: "border-muted-foreground",
};
const partLook = (fill: ShareFill, planned?: boolean) =>
  planned ? cn("share-planned border-2", outlines[fill]) : shareFills[fill];

export interface SharePart {
  key: string;
  /** Percent of the bar, calculated with the values (`src/modules/transactions/domain/shares.ts`). */
  share: number;
  fill: ShareFill;
  /** Expected, not yet happened: only the outline, in the same color. */
  planned?: boolean;
}

/** Same step for the same position in a list; from the fourth on, the lightest. */
export const stepFill = (index: number): ShareFill =>
  (["1", "2", "3", "4"] as const)[Math.min(index, 3)]!;

/**
 * A whole and its parts in one bar. Decorative for a screen reader, because each part is written
 * next to it with its value; with values hidden it is one plain bar, so no proportion leaks.
 */
export function ShareBar({
  parts,
  size = "md",
  marker,
  className,
}: {
  parts: readonly SharePart[];
  size?: "sm" | "md" | "lg" | "xl";
  /** A place on the bar, in percent, such as today within the month. */
  marker?: number;
  className?: string;
}) {
  const { hidden } = useFinancialPrivacy();
  const bar = (
    <div
      aria-hidden="true"
      data-share-bar
      data-track=""
      className={cn(
        "flex w-full gap-0.5 overflow-hidden rounded-[3px] bg-track",
        size === "sm" && "h-1.5",
        size === "md" && "h-2.5",
        size === "lg" && "h-3.5",
        size === "xl" && "h-5",
        marker === undefined && className,
      )}
    >
      {!hidden &&
        parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span
              key={part.key}
              data-part={part.key}
              className={cn(
                "h-full min-w-1 shrink transition-[width] duration-(--motion-settle) ease-enter",
                partLook(part.fill, part.planned),
              )}
              style={{ width: `${part.share}%` }}
            />
          ))}
    </div>
  );
  if (marker === undefined) return bar;
  return (
    <div className={cn("relative", className)}>
      {bar}
      {!hidden && (
        <span
          aria-hidden="true"
          data-marker=""
          className="absolute -inset-y-1 w-0.5 bg-foreground"
          style={{ insetInlineStart: `${marker}%` }}
        />
      )}
    </div>
  );
}

/** The mark that ties a written value to its part of the bar. */
export function ShareMark({
  fill,
  planned = false,
}: {
  fill: ShareFill;
  planned?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-3 shrink-0 rounded-[3px] forced-color-adjust-none",
        partLook(fill, planned),
      )}
    />
  );
}

"use client";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";

/** Colors of the parts of a bar. The steps of blue carry no meaning; the others do. */
export const shareFills = {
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

export interface SharePart {
  key: string;
  /** Percent of the bar, calculated with the values (`src/modules/transactions/domain/shares.ts`). */
  share: number;
  fill: ShareFill;
  /** Expected, not yet happened: the same color, hatched. */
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
  className,
}: {
  parts: readonly SharePart[];
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { hidden } = useFinancialPrivacy();
  return (
    <div
      aria-hidden="true"
      data-share-bar
      data-track=""
      className={cn(
        "flex w-full gap-0.5 overflow-hidden rounded-sm bg-track",
        size === "sm" && "h-1.5",
        size === "md" && "h-2.5",
        size === "lg" && "h-4",
        className,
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
                shareFills[part.fill],
                part.planned && "share-planned",
              )}
              style={{ width: `${part.share}%` }}
            />
          ))}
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
        "inline-block size-2.5 shrink-0 rounded-sm forced-color-adjust-none",
        shareFills[fill],
        planned && "share-planned",
      )}
    />
  );
}

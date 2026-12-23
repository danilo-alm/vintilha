"use client";
import type { ReactNode } from "react";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";
import { shareFills, type ShareFill } from "./share-bar";

export interface CascadeRow {
  key: string;
  label: ReactNode;
  value: ReactNode;
  /** Position in percent of the drawing (`cascade` in src/modules/transactions/domain/shares.ts). */
  start: number;
  width: number;
  fill: ShareFill;
  total?: boolean;
}

/**
 * The path of a balance, one row per step: each bar starts where the previous one ended. Rows are
 * a description list, so the drawing needs no separate text; hidden values take the bars away.
 */
export function CascadeChart({
  rows,
  zero,
  className,
}: {
  rows: readonly CascadeRow[];
  zero: number;
  className?: string;
}) {
  const { hidden } = useFinancialPrivacy();
  return (
    <dl data-chart-graphic="cascade" className={cn("text-[13px]", className)}>
      {rows.map((row) => (
        <div
          key={row.key}
          className={cn(
            "grid min-h-9 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-1.5 sm:grid-cols-[9rem_minmax(0,1fr)_9rem]",
            row.total && "border-t border-foreground font-semibold",
          )}
        >
          <dt className="min-w-0 leading-5">{row.label}</dt>
          <dd className="text-end leading-5 font-medium sm:order-last">
            {row.value}
          </dd>
          <div
            aria-hidden="true"
            className="relative h-3 max-sm:col-span-2 sm:h-4"
          >
            {!hidden && (
              <>
                <span
                  data-cascade={row.key}
                  className={cn(
                    "absolute inset-y-0 min-w-0.5 rounded-sm",
                    shareFills[row.fill],
                  )}
                  style={{ left: `${row.start}%`, width: `${row.width}%` }}
                />
                {zero > 0 && (
                  <span
                    className="absolute -inset-y-1 w-px bg-foreground"
                    style={{ left: `${zero}%` }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </dl>
  );
}

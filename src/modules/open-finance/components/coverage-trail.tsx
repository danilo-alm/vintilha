import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { Coverage } from "../read-models/connections";

/** The dots of what is missing have the color of the problem, not of the trail. */
const missing = { "--trail": "var(--danger)" } as CSSProperties;

/**
 * Up to which day the bank has told: a full line while it answered, dots for the days that are
 * missing until today. Decorative, because the dates are written beside it.
 */
export function CoverageTrail({
  coverage: { from, to, stopped },
  problem,
  className,
}: {
  coverage: Coverage;
  /** It ends in a problem, even when no whole day is missing yet. */
  problem: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("block h-3 px-1.5 forced-color-adjust-none", className)}
    >
      <span className="relative block h-full">
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-trail"
          style={{
            insetInlineStart: `${from}%`,
            insetInlineEnd: `${100 - to}%`,
          }}
        />
        {stopped && (
          <span
            className="trail-missing absolute end-0 top-1/2 h-1 -translate-y-1/2"
            style={{ ...missing, insetInlineStart: `calc(${to}% + 0.5rem)` }}
          />
        )}
        <span
          className={cn(
            "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full rtl:translate-x-1/2",
            problem ? "border-[3px] border-danger bg-card" : "bg-today",
          )}
          style={{ insetInlineStart: `${to}%` }}
        />
      </span>
    </span>
  );
}

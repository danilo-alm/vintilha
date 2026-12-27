"use client";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { trailPath } from "@/lib/trail-path";
import { useWidth } from "@/lib/use-width";
import { cn } from "@/lib/utils";

const height = 28;
const edge = 3;

/** Only the direction of a value over time, beside the value itself: no scale, dates or marks. */
export function Sparkline({
  values,
  className,
}: {
  values: readonly string[];
  className?: string;
}) {
  const { hidden } = useFinancialPrivacy();
  const [box, width] = useWidth<HTMLDivElement>(145);
  // Amounts only become heights here.
  const heights = values.map(Number);
  const low = Math.min(...heights);
  const span = Math.max(...heights) - low || 1;
  const line = trailPath(
    heights.map((value, index) => ({
      x: edge + (index / Math.max(1, heights.length - 1)) * (width - edge * 2),
      y: edge + (1 - (value - low) / span) * (height - edge * 2),
    })),
    true,
  );
  return (
    <div ref={box} aria-hidden="true" className={cn("min-w-0", className)}>
      <svg
        data-sparkline=""
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-w-full"
      >
        <path
          d={hidden ? `M${edge} ${height / 2}H${width - edge}` : line}
          fill="none"
          className={hidden ? "stroke-divider" : "stroke-trail"}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

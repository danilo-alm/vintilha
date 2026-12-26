"use client";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";

/** From nothing to the goal: the solid part is saved, the dotted one is what is missing. */
export function GoalTrail({
  percent,
  expected,
  label,
}: {
  percent: number;
  /** Where it should be by now, in percent, for a goal with a date. */
  expected?: number | null;
  label: string;
}) {
  const { hidden } = useFinancialPrivacy();
  const saved = Math.min(Math.max(percent, 0), 100);
  const reached = !hidden && saved >= 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={hidden ? undefined : Math.round(saved)}
      className="relative h-4 w-full forced-color-adjust-none"
    >
      <span className="trail-dotted absolute start-0 end-2 top-[7px] h-0.5" />
      {!hidden && (
        <span
          data-part="saved"
          className="motion-meter absolute start-0 top-[5px] h-1.5 min-w-2 rounded-full bg-trail"
          style={{ width: `${saved}%` }}
        />
      )}
      {!hidden && typeof expected === "number" && (
        <span
          className="absolute top-0 h-4 w-0.5 bg-muted-foreground"
          style={{
            insetInlineStart: `${Math.min(Math.max(expected, 0), 100)}%`,
          }}
        />
      )}
      <span
        className={`absolute end-0 top-px size-3.5 rounded-full border-3 border-today ${reached ? "bg-today" : "bg-card"}`}
      />
    </div>
  );
}

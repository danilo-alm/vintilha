"use client";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";

const fills = {
  data: "bg-data",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

/** Proportion bar. Width is presentation only; a proportion reveals values, so privacy hides it. */
export function Meter({
  value,
  label,
  tone = "data",
  className,
}: {
  value: number;
  label: string;
  tone?: keyof typeof fills;
  className?: string;
}) {
  const { hidden } = useFinancialPrivacy();
  const percent = Number.isFinite(value)
    ? Math.min(Math.max(value, 0), 100)
    : 0;
  return (
    <div
      role="progressbar"
      data-track=""
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={hidden ? undefined : Math.round(percent)}
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-track",
        className,
      )}
    >
      {!hidden && percent > 0 && (
        <div
          className={cn(
            "motion-meter h-full min-w-1 rounded-full transition-[width] duration-(--motion-settle) ease-enter",
            fills[tone],
          )}
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  );
}

/** Text derived from private amounts (for example a percentage) that follows the privacy toggle. */
export function Masked({ children }: { children: React.ReactNode }) {
  const { hidden } = useFinancialPrivacy();
  return hidden ? <span aria-hidden="true">••</span> : <>{children}</>;
}

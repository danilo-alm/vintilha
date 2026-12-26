import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { HelpPopover } from "./help-popover";

/** Label/value pair; render inside a <dl>, usually through StatGrid. */
export function Stat({
  label,
  children,
  hint,
  emphasis = false,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
  emphasis?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1 text-xs leading-4 text-muted-foreground">
        <span>{label}</span>
        {/* As tall as the label, so the value lines up with that of a neighbour without a hint. */}
        {hint && (
          <HelpPopover label={label} className="-my-3.5 pointer-fine:-my-1">
            {hint}
          </HelpPopover>
        )}
      </dt>
      <dd
        className={cn(
          "mt-0.5 leading-5 font-medium",
          emphasis ? "text-lg font-semibold tracking-tight" : "text-[13px]",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

export function StatGrid({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <dl data-slot="stat-grid" className={cn("grid gap-x-4 gap-y-3", className)}>
      {children}
    </dl>
  );
}

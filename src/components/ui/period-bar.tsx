import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The heading line of a block that answers for a period: the month on the left and, on the right,
 * what else changes the block. One line at every width: inside it, controls shorten by container
 * query (`@min-[…]`) instead of wrapping.
 */
export function PeriodBar({
  period,
  children,
  divider = true,
  className,
}: {
  period: ReactNode;
  children?: ReactNode;
  divider?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "@container relative z-10 px-1.5 sm:px-2.5",
        divider && "border-b border-divider",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-1 py-1">
        {/* Alone on a phone, the month sits between its arrows, one at each end. */}
        <div
          className={cn(
            "min-w-0 shrink-0",
            !children &&
              "max-sm:w-full max-sm:[&>nav]:flex max-sm:[&>nav]:justify-between",
          )}
        >
          {period}
        </div>
        {children && <div className="min-w-0">{children}</div>}
      </div>
    </div>
  );
}

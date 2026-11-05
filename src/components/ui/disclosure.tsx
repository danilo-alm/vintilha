import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Native <details>, so it works without JavaScript and with the keyboard. The chevron targets
 * its own summary because a Tailwind group-open would also rotate closed nested disclosures.
 */
export function Disclosure({
  summary,
  icon: Icon,
  open,
  variant = "inline",
  meta,
  className,
  children,
}: {
  summary: ReactNode;
  icon?: LucideIcon;
  open?: boolean;
  variant?: "inline" | "card";
  meta?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <details
      open={open}
      className={cn(
        "min-w-0",
        variant === "card" &&
          "rounded-xl border border-divider bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]",
        className,
      )}
    >
      <summary
        className={cn(
          "flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-medium select-none pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden",
          variant === "card"
            ? "rounded-xl px-4 py-2 text-sm hover:bg-subtle"
            : "w-fit text-[13px] text-primary hover:underline",
        )}
      >
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform [details[open]>summary>&]:rotate-90"
        />
        {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
        <span className="min-w-0">{summary}</span>
        {meta && (
          <span className="ms-auto flex items-center gap-2 ps-2">{meta}</span>
        )}
      </summary>
      <div
        className={cn(
          "motion-disclosure-body",
          variant === "card" ? "border-t border-divider p-4" : "pt-1",
        )}
      >
        {children}
      </div>
    </details>
  );
}

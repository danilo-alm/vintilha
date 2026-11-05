import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { HelpPopover } from "@/components/ui/help-popover";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";

/** KPI tile. `primary` is reserved for the one number a page exists to answer. */
export function MetricCard({
  label,
  value,
  description,
  detail,
  icon: Icon,
  tone = "neutral",
  primary = false,
  href,
  linkLabel,
  linkAriaLabel,
  className,
}: {
  label: string;
  value: ReactNode;
  description?: string;
  detail?: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  primary?: boolean;
  href?: string;
  linkLabel?: string;
  linkAriaLabel?: string;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "metric-card flex min-w-0 flex-col gap-1.5 p-3.5",
        primary &&
          "border-primary bg-primary text-primary-foreground [&_[data-zero-state]]:text-current",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <p
            className={cn(
              "min-w-0 text-xs leading-4 font-medium",
              !primary && "text-muted-foreground",
            )}
          >
            {label}
          </p>
          {description && (
            <HelpPopover label={label}>{description}</HelpPopover>
          )}
        </div>
        {primary ? (
          <span className="flex size-7 shrink-0 items-center justify-center">
            <Icon aria-hidden="true" className="size-4" />
          </span>
        ) : (
          <IconTile icon={Icon} tone={tone} size="sm" />
        )}
      </div>
      <p className="metric-value leading-7 font-semibold tracking-tight">
        {value}
      </p>
      {detail && (
        <p
          className={cn(
            "text-xs leading-4",
            !primary && "text-muted-foreground",
          )}
        >
          {detail}
        </p>
      )}
      {href && (
        <Link
          href={href}
          aria-label={linkAriaLabel}
          className={cn(
            "mt-auto inline-flex min-h-11 w-fit items-center gap-1 text-xs font-medium hover:underline pointer-fine:min-h-6",
            !primary && "text-primary",
          )}
        >
          {linkLabel}
          <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      )}
    </Card>
  );
}

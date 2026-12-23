import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { HelpPopover } from "@/components/ui/help-popover";
import { cn } from "@/lib/utils";

/** One figure and what it is: no icon, since the label says it. `primary` is reserved for the one a page exists to answer: it is larger, not louder. */
export function MetricCard({
  label,
  value,
  description,
  detail,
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
  primary?: boolean;
  href?: string;
  linkLabel?: string;
  linkAriaLabel?: string;
  className?: string;
}) {
  return (
    <Card
      data-main={primary || undefined}
      className={cn("metric-card flex min-w-0 flex-col gap-1 p-4", className)}
    >
      <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <p className="min-w-0 text-[13px] leading-5">{label}</p>
        {description && <HelpPopover label={label}>{description}</HelpPopover>}
      </div>
      <p className="metric-value leading-7 font-semibold tracking-[-0.01em]">
        {value}
      </p>
      {detail && (
        <p className="text-xs leading-4 text-muted-foreground">{detail}</p>
      )}
      {href && (
        <Link
          href={href}
          aria-label={linkAriaLabel}
          className="mt-auto inline-flex min-h-11 w-fit items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
        >
          {linkLabel}
          <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      )}
    </Card>
  );
}

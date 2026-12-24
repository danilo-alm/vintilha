import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { IconTile, type Tone } from "./icon-tile";

/** Styled zero-data placeholder: says what will appear here and offers the next step. */
export function EmptyState({
  icon,
  tone,
  title,
  description,
  action,
  heading: Heading = "h2",
  className,
}: {
  icon: IconComponent;
  tone?: Tone;
  title: string;
  description?: string;
  action?: ReactNode;
  heading?: "h2" | "h3" | "p";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border border-outline bg-card px-4 py-7 text-center",
        className,
      )}
    >
      <IconTile
        icon={icon}
        tone={tone}
        size="lg"
        className={tone === "success" ? "motion-pop" : undefined}
      />
      <Heading className="mt-1 text-sm font-semibold">{title}</Heading>
      {description && (
        <p className="max-w-md text-[13px] leading-5 text-muted-foreground">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}

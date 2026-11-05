import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "./card";
import { HelpPopover } from "./help-popover";
import { IconTile, type Tone } from "./icon-tile";

/** Titled card. `flush` lets lists and tables touch the card edges. */
export function Panel({
  title,
  description,
  icon,
  tone = "neutral",
  actions,
  flush = false,
  heading: Heading = "h2",
  className,
  children,
}: {
  title: ReactNode;
  description?: string;
  icon?: LucideIcon;
  tone?: Tone;
  actions?: ReactNode;
  flush?: boolean;
  heading?: "h2" | "h3";
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("min-w-0", className)}>
      <Card className="h-full overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-3">
          <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
            {icon && <IconTile icon={icon} tone={tone} size="sm" />}
            <div className="flex min-w-0 items-center gap-1">
              <Heading
                id={id}
                className="min-w-0 text-sm leading-5 font-semibold"
              >
                {title}
              </Heading>
              {description && (
                <HelpPopover
                  label={typeof title === "string" ? title : undefined}
                >
                  {description}
                </HelpPopover>
              )}
            </div>
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2 has-[form]:max-sm:w-full">
              {actions}
            </div>
          )}
        </div>
        {children !== undefined && (
          <div className={flush ? "border-t border-divider" : "px-4 pb-4"}>
            {children}
          </div>
        )}
      </Card>
    </section>
  );
}

/** Title above content, without a surrounding card. */
export function Section({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("mt-6 min-w-0", className)}>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-48 items-center gap-1">
          <h2 id={id} className="min-w-0 text-[15px] leading-5 font-semibold">
            {title}
          </h2>
          {description && (
            <HelpPopover label={title}>{description}</HelpPopover>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 has-[form]:max-sm:w-full">
            {actions}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

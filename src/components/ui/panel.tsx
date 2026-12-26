import { useId, type ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Card } from "./card";
import { HelpPopover } from "./help-popover";

/** The title is enough to find a card; a mark beside it only says that something needs attention. */
const markTones = {
  warning: "text-warning",
  danger: "text-danger",
} as const;

/** Titled card. `flush` lets lists and tables touch the card edges. */
export function Panel({
  title,
  description,
  mark,
  actions,
  flush = false,
  heading: Heading = "h2",
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  mark?: { icon: IconComponent; tone: keyof typeof markTones };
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-2">
          <div className="flex min-w-0 flex-1 basis-auto max-sm:grow-[9999] items-center gap-2.5">
            {mark && (
              <mark.icon
                aria-hidden="true"
                className={cn("size-[18px] shrink-0", markTones[mark.tone])}
              />
            )}
            <div className="flex min-h-6 min-w-0 items-center gap-1">
              <Heading
                id={id}
                className="min-w-0 text-base leading-6 font-semibold"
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
            <div className="action-row flex max-w-full min-w-0 flex-wrap items-center gap-2 max-sm:grow has-[form]:max-sm:w-full">
              {actions}
            </div>
          )}
        </div>
        {children !== undefined && (
          <div className={flush ? undefined : "px-4 pb-4"}>{children}</div>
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
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("mt-6 min-w-0", className)}>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-[9999_1_auto] items-center gap-1">
          <h2 id={id} className="min-w-0 text-base leading-6 font-semibold">
            {title}
          </h2>
          {description && (
            <HelpPopover label={title}>{description}</HelpPopover>
          )}
        </div>
        {actions && (
          <div className="action-row flex max-w-full min-w-0 flex-wrap items-center gap-2 max-sm:grow has-[form]:max-sm:w-full">
            {actions}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

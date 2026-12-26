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
  note,
  mark,
  value,
  actions,
  flush = false,
  heading: Heading = "h2",
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** One short visible line under the title, such as what the card counts. */
  note?: ReactNode;
  mark?: { icon: IconComponent; tone: keyof typeof markTones };
  /** What the card adds up to, at the end of the title line. */
  value?: ReactNode;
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
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-4 pb-2",
            !flush && "sm:px-6 sm:pt-5",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 max-sm:grow-[9999] items-center gap-2.5",
              value ? "basis-0" : "basis-auto",
            )}
          >
            {mark && (
              <mark.icon
                aria-hidden="true"
                className={cn("size-[18px] shrink-0", markTones[mark.tone])}
              />
            )}
            <div className="min-w-0">
              <div className="flex min-h-7 min-w-0 items-center gap-1">
                <Heading
                  id={id}
                  className="min-w-0 text-[17px] leading-[1.35rem] font-semibold"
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
              {note && (
                <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                  {note}
                </p>
              )}
            </div>
          </div>
          {value && (
            <p className="shrink-0 self-start text-lg leading-7 font-semibold">
              {value}
            </p>
          )}
          {actions && (
            <div className="action-row flex max-w-full min-w-0 flex-wrap items-center gap-2 max-sm:grow has-[form]:max-sm:w-full">
              {actions}
            </div>
          )}
        </div>
        {children !== undefined && (
          <div className={flush ? undefined : "px-4 pb-4.5 sm:px-6 sm:pb-5.5"}>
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
          <h2 id={id} className="min-w-0 text-[17px] leading-6 font-semibold">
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

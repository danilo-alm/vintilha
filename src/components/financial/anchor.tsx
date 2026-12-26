import Link from "next/link";
import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { HelpPopover } from "@/components/ui/help-popover";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { PeriodBar } from "@/components/ui/period-bar";
import { cn } from "@/lib/utils";
import { ShareMark, type ShareFill } from "./share-bar";

/**
 * The one night block of a page: the number that the page exists to answer, and what forms it.
 * Everything else stays on light surfaces, or nothing would stand out.
 */
export function Anchor({
  period,
  filter,
  moment,
  className,
  bodyClassName,
  children,
}: {
  /** The month that the figures answer for: a `MonthSwitcher`, as the heading of the block. */
  period?: ReactNode;
  /** What else narrows the figures, on the same line. */
  filter?: ReactNode;
  /** The month of the figures: when it changes, they come in from its side. */
  moment?: string;
  className?: string;
  /** Layout of the figures, under the period. */
  bodyClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-anchor=""
      className={cn(
        "night min-w-0 rounded-xl border border-outline bg-card",
        className,
      )}
    >
      {period && (
        <PeriodBar period={period} divider={Boolean(children)}>
          {filter}
        </PeriodBar>
      )}
      {children && (
        <div
          className={cn(
            "px-4 py-4.5 sm:px-6 sm:py-5.5",
            period && "pt-3 sm:pt-4",
            bodyClassName,
          )}
        >
          {children}
          {moment && <SwitchMotion value={moment} />}
        </div>
      )}
    </div>
  );
}

/** One answer inside the anchor: its name, the figure, one short fact and its shape. */
export function AnchorFigure({
  label,
  value,
  aside,
  help,
  heading: Heading = "h2",
  className,
  children,
}: {
  label: string;
  value: ReactNode;
  /** A short fact that qualifies the figure, such as a date or a rate per day. */
  aside?: ReactNode;
  help?: ReactNode;
  heading?: "h2" | "h3";
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn("@container min-w-0", className)}
    >
      <div className="flex min-h-6 items-center gap-1">
        <Heading
          id={id}
          className="text-[15px] leading-5 text-muted-foreground"
        >
          {label}
        </Heading>
        {help && <HelpPopover label={label}>{help}</HelpPopover>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <p
          data-anchor-value=""
          className="text-[clamp(1.5rem,10.4cqi,2.125rem)] leading-[1.2] sm:text-[clamp(1.75rem,13.4cqi,2.5rem)] has-data-long:text-[clamp(1rem,8.6cqi,2.125rem)] has-data-long:sm:text-[clamp(1rem,8.6cqi,2.5rem)] font-semibold tracking-[-0.02em]"
        >
          {value}
        </p>
        {aside && <p className="text-[15px] leading-6">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

export interface BreakdownItem {
  key: string;
  label: ReactNode;
  value: ReactNode;
  fill?: ShareFill;
  planned?: boolean;
  /** Written before the value when the part is taken from the whole. */
  minus?: boolean;
  /** Spoken in place of the sign. */
  minusLabel?: string;
  href?: string;
  /** The part that filters the page now. */
  current?: boolean;
}

/** The written side of a bar: a mark, a name and a value per part, each leading to its records. */
export function Breakdown({
  items,
  className,
}: {
  items: readonly BreakdownItem[];
  className?: string;
}) {
  // Lines without a link keep the room of the arrow, so that the values form one column.
  const linked = items.some((item) => item.href);
  return (
    <dl className={cn("text-[13px]", className)}>
      {items.map((item) => (
        <div
          key={item.key}
          className={cn(
            "relative -mx-2 flex min-h-11 flex-wrap items-center gap-x-1 rounded-lg px-2 pointer-fine:min-h-8",
            item.href &&
              "group/part transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring",
            item.current && "bg-primary-soft",
          )}
        >
          <dt className="flex min-w-0 flex-auto items-center gap-1.5 leading-5">
            {item.fill && <ShareMark fill={item.fill} planned={item.planned} />}
            {item.href ? (
              <Link
                href={item.href}
                scroll={item.current === undefined ? undefined : false}
                aria-current={item.current ? "true" : undefined}
                className="min-w-0 after:absolute after:inset-0 focus-visible:outline-none"
              >
                {item.label}
              </Link>
            ) : (
              <span className="min-w-0">{item.label}</span>
            )}
          </dt>
          <dd className="ms-auto flex items-center gap-1 text-end leading-5 font-medium">
            <span>
              {item.minus && (
                <>
                  <span aria-hidden="true">{"\u2212"}</span>
                  <span className="sr-only">{item.minusLabel} </span>
                </>
              )}
              {item.value}
            </span>
            {item.href ? (
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            ) : (
              linked && <span aria-hidden="true" className="size-3.5" />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

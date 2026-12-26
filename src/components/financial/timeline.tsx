import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter } from "next-intl";
import { cn } from "@/lib/utils";
import { StateDot, type DotState } from "./state-dot";

export interface TimelineItem {
  key: string;
  date: string;
  title: ReactNode;
  note?: ReactNode;
  value?: ReactNode;
  /** Logo of the bank, before the title. */
  lead?: ReactNode;
  href?: string;
  state?: DotState;
  /** One next step for this item. */
  action?: ReactNode;
  /** Shows or hides what can be done with the item, when that is not in sight. */
  onToggle?: () => void;
  expanded?: boolean;
}

/** Dates in the order they come, on the same line as the trail. A day is written once. */
export function Timeline({
  items,
  phoneLimit,
  className,
}: {
  items: readonly TimelineItem[];
  /** On a phone, only this many; the page offers the rest. */
  phoneLimit?: number;
  className?: string;
}) {
  const format = useFormatter();
  const part = (date: string, options: Record<string, string>) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  return (
    <ol className={className}>
      {items.map((item, index) => {
        const last = index === items.length - 1;
        const before = items[index - 1]?.date;
        const repeated = before === item.date;
        // The month is written where it starts; the others only say it aloud.
        const sameMonth = before?.slice(0, 7) === item.date.slice(0, 7);
        const state = item.state ?? "plan";
        const body = (
          <>
            <span className="min-w-0 flex-1 max-[22.4rem]:basis-full">
              <span className="flex items-start gap-1.5 text-[15px] sm:gap-2 leading-5 font-medium">
                {item.lead}
                <span className="min-w-0 break-words">{item.title}</span>
              </span>
              {item.note && (
                <span className="mt-px block text-[13px] leading-[1.125rem] text-muted-foreground">
                  {item.note}
                </span>
              )}
            </span>
            {item.value && (
              <span className="shrink-0 text-end text-[15px] leading-5 font-semibold max-[22.4rem]:order-last max-[22.4rem]:basis-full max-[22.4rem]:text-start">
                {item.value}
              </span>
            )}
          </>
        );
        const row =
          "flex items-start gap-2 py-2.5 max-[22.4rem]:flex-wrap max-[22.4rem]:gap-y-1 sm:gap-2.5";
        return (
          <li
            key={item.key}
            className={cn(
              "flex gap-3",
              phoneLimit !== undefined &&
                index >= phoneLimit &&
                "max-sm:hidden",
            )}
          >
            <time
              dateTime={item.date}
              className="flex w-8 shrink-0 flex-col items-end pt-2.5 leading-[1.1] sm:w-11"
            >
              <span className={cn(repeated && "sr-only")}>
                <span className="block text-end text-lg leading-5 font-semibold tabular-nums">
                  {part(item.date, { day: "numeric" })}
                </span>
                <span
                  className={cn(
                    "block text-end text-xs leading-3.5 text-muted-foreground",
                    sameMonth && "sr-only",
                  )}
                >
                  {part(item.date, { month: "short" }).replace(".", "")}
                </span>
              </span>
            </time>
            <span
              aria-hidden="true"
              className="relative flex w-3 shrink-0 justify-center"
            >
              <span
                className={cn(
                  "absolute start-[5px] w-0.5",
                  state === "done" ? "bg-trail" : "trail-dotted-y",
                  index === 0 ? "top-5" : "top-0",
                  last ? "bottom-[calc(100%-1.25rem)]" : "bottom-0",
                )}
              />
              <StateDot state={state} size={12} className="relative mt-3.5" />
            </span>
            <div
              className={cn(
                "min-w-0 flex-1",
                !last && "border-b border-divider",
                item.action && "pb-3",
              )}
            >
              {item.href ? (
                <Link
                  href={item.href}
                  className={cn(
                    row,
                    "-mx-2 rounded-lg px-2 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  )}
                >
                  {body}
                </Link>
              ) : item.onToggle ? (
                <button
                  type="button"
                  aria-expanded={Boolean(item.expanded)}
                  onClick={item.onToggle}
                  className={cn(
                    row,
                    "-mx-2 w-[calc(100%+1rem)] rounded-lg px-2 text-start transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  )}
                >
                  {body}
                </button>
              ) : (
                <div className={row}>{body}</div>
              )}
              {item.action}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

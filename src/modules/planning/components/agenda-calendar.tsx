"use client";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { StateDot, type DotState } from "@/components/financial/state-dot";
import { cn } from "@/lib/utils";

export interface CalendarChip {
  key: string;
  title: string;
  amount: ReactNode;
  state: DotState;
}
export interface CalendarDay {
  date: string;
  number: number;
  /** Short name of the month, on its first day and on the first cell. */
  month: string | null;
  past: boolean;
  today: boolean;
  selected: boolean;
  business: boolean;
  href: string;
  label: string;
  chips: CalendarChip[];
}

const visibleChips = 3;
const shifted = (date: string, days: number) => {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

/**
 * Whole weeks as a grid of links: the day is chosen through the URL, so it works without script and
 * survives a reload. Narrow containers show one hollow dot per item; text only where it fits.
 */
export function AgendaCalendar({
  label,
  weekdays,
  weeks,
}: {
  label: string;
  weekdays: { short: string; long: string }[];
  weeks: CalendarDay[][];
}) {
  const t = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const grid = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const days = weeks.flat();
  const selected = days.find((day) => day.selected)?.date ?? days[0]?.date;
  const tabStop = days.some((day) => day.date === focused) ? focused : selected;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = (event.target as HTMLElement).dataset.date;
    if (!current) return;
    const weekday = new Date(`${current}T12:00:00Z`).getUTCDay();
    const delta = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: 6 - weekday,
    }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    grid.current
      ?.querySelector<HTMLElement>(`[data-date="${shifted(current, delta)}"]`)
      ?.focus();
  };
  return (
    <div className="@container">
      <div
        ref={grid}
        role="grid"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="space-y-[3px]"
      >
        <div role="row" className="grid grid-cols-7 gap-[3px]">
          {weekdays.map((weekday) => (
            <div
              key={weekday.long}
              role="columnheader"
              aria-label={weekday.long}
              className="min-w-0 py-1 text-center text-[13px] leading-5 text-muted-foreground @xl:px-2 @xl:text-start"
            >
              <span aria-hidden="true">{weekday.short}</span>
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div
            key={week[0]!.date}
            role="row"
            className="grid grid-cols-7 gap-[3px]"
          >
            {week.map((day) => (
              <div
                key={day.date}
                role="gridcell"
                aria-selected={day.selected}
                className="min-w-0"
              >
                <Link
                  href={day.href}
                  scroll={false}
                  data-date={day.date}
                  tabIndex={day.date === tabStop ? 0 : -1}
                  aria-current={day.today ? "date" : undefined}
                  onFocus={() => setFocused(day.date)}
                  className={cn(
                    "flex h-full min-h-14.5 min-w-0 flex-col items-center gap-1.5 rounded-sm py-1.5 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @xl:min-h-31 @xl:items-stretch @xl:gap-1 @xl:px-2",
                    !day.business && "bg-background",
                    day.past && "text-muted-foreground",
                    day.selected &&
                      "bg-primary-soft inset-ring-2 inset-ring-primary hover:bg-primary-soft",
                  )}
                >
                  <span className="sr-only">{day.label}</span>
                  <span
                    aria-hidden="true"
                    className="flex items-baseline gap-1 text-[15px] leading-5 @xl:text-base @xl:leading-5"
                  >
                    <span
                      className={cn(
                        "tabular-nums",
                        (day.today || day.chips.length > 0) && "font-semibold",
                        day.today &&
                          "rounded-full bg-primary px-[7px] text-primary-foreground",
                      )}
                    >
                      {day.number}
                    </span>
                    {day.month && (
                      <span className="text-xs text-muted-foreground">
                        {day.month}
                      </span>
                    )}
                    {day.today && (
                      <span className="hidden text-xs text-muted-foreground @xl:inline">
                        {p("todayLower")}
                      </span>
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-2 items-center justify-center gap-[3px] @xl:hidden"
                  >
                    {day.chips.slice(0, 3).map((chip) => (
                      <StateDot key={chip.key} state={chip.state} size={8} />
                    ))}
                  </span>
                  <span
                    aria-hidden="true"
                    className="hidden min-w-0 flex-col gap-1 text-[13px] leading-[1.05rem] @xl:flex"
                  >
                    {day.chips.slice(0, visibleChips).map((chip) => (
                      <span key={chip.key} className="block min-w-0">
                        <span className="line-clamp-2 [overflow-wrap:anywhere]">
                          {chip.title}
                        </span>
                        {chip.amount && (
                          <span className="block font-semibold tracking-tight">
                            {chip.amount}
                          </span>
                        )}
                      </span>
                    ))}
                    {day.chips.length > visibleChips && (
                      <span className="text-muted-foreground">
                        {t("calendarMore", {
                          count: day.chips.length - visibleChips,
                        })}
                      </span>
                    )}
                  </span>
                </Link>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

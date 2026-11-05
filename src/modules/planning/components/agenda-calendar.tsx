"use client";
import { useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { toneClasses } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { agendaStyle, type AgendaCategory } from "./agenda-categories";

export interface CalendarChip {
  key: string;
  category: AgendaCategory;
  title: string;
  amount: string | null;
  sign: "+" | "−" | "";
  done: boolean;
}
export interface CalendarDay {
  date: string;
  number: number;
  inMonth: boolean;
  today: boolean;
  selected: boolean;
  business: boolean;
  href: string;
  label: string;
  chips: CalendarChip[];
}

const visibleChips = 2;
const visibleMarkers = 3;
const shifted = (date: string, days: number) => {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

/**
 * The month as a grid of links: the day is chosen through the URL, so it works without script and
 * survives a reload. Narrow containers show one marker per kind; text only where it fits.
 */
export function AgendaCalendar({
  label,
  weekdays,
  weeks,
}: {
  label: string;
  weekdays: { short: string; narrow: string; long: string }[];
  weeks: CalendarDay[][];
}) {
  const t = useTranslations("PlanningExtras");
  const grid = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const days = weeks.flat().filter((day) => day.inMonth);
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
      <div ref={grid} role="grid" aria-label={label} onKeyDown={onKeyDown}>
        <div role="row" className="grid grid-cols-7 border-b border-divider">
          {weekdays.map((weekday) => (
            <div
              key={weekday.long}
              role="columnheader"
              aria-label={weekday.long}
              className="min-w-0 py-1.5 text-center text-[11px] leading-4 font-medium text-muted-foreground @xl:px-2 @xl:text-start"
            >
              <span aria-hidden="true" className="@xl:hidden">
                {weekday.narrow}
              </span>
              <span aria-hidden="true" className="hidden @xl:inline">
                {weekday.short}
              </span>
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div
            key={week[0]!.date}
            role="row"
            className="grid grid-cols-7 divide-x divide-divider border-b border-divider last:border-b-0"
          >
            {week.map((day) => {
              const categories = [
                ...new Set(day.chips.map((chip) => chip.category)),
              ];
              return (
                <div
                  key={day.date}
                  role="gridcell"
                  aria-selected={day.inMonth ? day.selected : undefined}
                  className={cn(
                    "min-w-0",
                    !day.business && day.inMonth && "bg-subtle/60",
                  )}
                >
                  {day.inMonth ? (
                    <Link
                      href={day.href}
                      scroll={false}
                      data-date={day.date}
                      tabIndex={day.date === tabStop ? 0 : -1}
                      aria-current={day.today ? "date" : undefined}
                      onFocus={() => setFocused(day.date)}
                      className={cn(
                        "flex h-full min-h-14 min-w-0 flex-col items-center gap-1 p-1 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @xl:min-h-24 @xl:items-stretch @xl:p-1.5",
                        day.selected &&
                          "bg-primary-soft/50 inset-ring-2 inset-ring-primary hover:bg-primary-soft/50",
                      )}
                    >
                      <span className="sr-only">{day.label}</span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs leading-none tabular-nums",
                          day.today
                            ? "bg-primary font-semibold text-primary-foreground"
                            : "text-foreground",
                        )}
                      >
                        {day.number}
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex flex-wrap items-center justify-center gap-0.5 @xl:hidden"
                      >
                        {categories.slice(0, visibleMarkers).map((category) => {
                          const { icon: Icon, text } = agendaStyle[category];
                          return (
                            <Icon
                              key={category}
                              className={cn("size-3 shrink-0", text)}
                            />
                          );
                        })}
                        {categories.length > visibleMarkers && (
                          <span className="text-[10px] leading-3 font-semibold text-muted-foreground">
                            +
                          </span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="hidden min-w-0 flex-col gap-1 @xl:flex"
                      >
                        {day.chips.slice(0, visibleChips).map((chip) => {
                          const { icon: Icon, tone } =
                            agendaStyle[chip.category];
                          return (
                            <span
                              key={chip.key}
                              title={chip.title}
                              className={cn(
                                "block min-w-0 rounded px-1 py-0.5 text-[11px] leading-[14px]",
                                chip.category === "debit"
                                  ? "border border-dashed border-input text-muted-foreground"
                                  : toneClasses[tone],
                                // Done items lose emphasis by the check mark and line, keeping contrast.
                                chip.done && "line-through decoration-1",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-1 font-medium">
                                {chip.done ? (
                                  <Check className="size-3 shrink-0" />
                                ) : (
                                  <Icon className="size-3 shrink-0" />
                                )}
                                <span className="min-w-0 truncate">
                                  {chip.title}
                                </span>
                              </span>
                              {chip.amount && (
                                <span className="block truncate text-foreground/80 tabular-nums">
                                  {chip.sign}
                                  <MoneyValue value={chip.amount} />
                                </span>
                              )}
                            </span>
                          );
                        })}
                        {day.chips.length > visibleChips && (
                          <span className="px-1 text-[11px] leading-[14px] font-medium text-muted-foreground">
                            {t("calendarMore", {
                              count: day.chips.length - visibleChips,
                            })}
                          </span>
                        )}
                      </span>
                    </Link>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex min-h-14 flex-col items-center p-1 @xl:min-h-24 @xl:items-start @xl:p-1.5"
                    >
                      <span className="flex size-6 items-center justify-center text-xs leading-none text-muted-foreground/60 tabular-nums">
                        {day.number}
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

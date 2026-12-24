"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  addMonths,
  addMonthsToMonth,
  clampIsoDate,
  dayOfWeek,
  daysInMonth,
  displayInstant,
  firstDayOfWeek,
  formatIsoDate,
  formatIsoMonth,
  isMonthOutOfRange,
  isOutOfRange,
  monthGrid,
  parseIsoDate,
  parseIsoMonth,
  todayParts,
  type DateParts,
  type MonthParts,
} from "@/lib/calendar-date";
import { cn } from "@/lib/utils";
import { fieldPanelAction } from "./field-styles";

const utc = { timeZone: "UTC" } as const;

const navButton =
  "flex size-11 shrink-0 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent pointer-fine:size-8";

/** A cell of either grid: the same selected, today, focus and outside-range treatment. */
const cell = (selected: boolean, current: boolean, off: boolean) =>
  cn(
    "cursor-default rounded-md text-center text-[13px] leading-5 tabular-nums transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
    selected
      ? "bg-primary font-medium text-primary-foreground forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:[forced-color-adjust:none]"
      : !off && "hover:bg-subtle",
    current &&
      !selected &&
      "font-semibold text-primary ring-1 ring-primary ring-inset forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-solid",
    off && "cursor-not-allowed text-muted-foreground line-through opacity-50",
  );

/** Tab stays in the panel, Escape closes it, and the dialog beneath never sees either. */
function usePanelKeys(onClose: () => void, inline = false) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (inline) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "Tab") {
      const stops = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [tabindex="0"]',
        ),
      );
      const first = stops[0];
      const last = stops.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };
}

function Header({
  label,
  labelButton,
  previous,
  next,
  previousLabel,
  nextLabel,
  previousDisabled,
  nextDisabled,
  headingId,
}: {
  label: string;
  labelButton?: { aria: string; onClick: () => void };
  previous: () => void;
  next: () => void;
  previousLabel: string;
  nextLabel: string;
  previousDisabled: boolean;
  nextDisabled: boolean;
  headingId: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={navButton}
        aria-label={previousLabel}
        disabled={previousDisabled}
        onClick={previous}
      >
        <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
      </button>
      {labelButton ? (
        <button
          type="button"
          onClick={labelButton.onClick}
          aria-label={`${label}. ${labelButton.aria}`}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-control px-2 text-[13px] font-semibold transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-8"
        >
          <span
            id={headingId}
            aria-live="polite"
            className="truncate first-letter:uppercase"
          >
            {label}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
        </button>
      ) : (
        <span
          id={headingId}
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-[13px] font-semibold tabular-nums"
        >
          {label}
        </span>
      )}
      <button
        type="button"
        className={navButton}
        aria-label={nextLabel}
        disabled={nextDisabled}
        onClick={next}
      >
        <ChevronRight aria-hidden="true" className="size-4 rtl:rotate-180" />
      </button>
    </div>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1 flex gap-1 border-t border-divider pt-1">
      {children}
    </div>
  );
}

/** Twelve months of a year. Serves the month field and the month step of the date panel. */
function MonthGrid({
  year,
  cursor,
  selected,
  current,
  min,
  max,
  headingId,
  autoFocus,
  onCursor,
  onPick,
}: {
  year: number;
  cursor: MonthParts;
  selected: string;
  current: MonthParts;
  min?: string;
  max?: string;
  headingId: string;
  autoFocus: boolean;
  onCursor: (next: MonthParts) => void;
  onPick: (month: MonthParts) => void;
}) {
  const locale = useLocale();
  const names = useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, { month: "short", ...utc });
    const full = new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      ...utc,
    });
    return (forYear: number) =>
      Array.from({ length: 12 }, (_, index) => {
        const date = displayInstant({
          year: forYear,
          month: index + 1,
          day: 1,
        });
        return {
          short: short.format(date).replace(".", ""),
          full: full.format(date),
        };
      });
  }, [locale]);
  const grid = useRef<HTMLTableElement>(null);
  const focusing = useRef(autoFocus);
  useEffect(() => {
    if (focusing.current) {
      focusing.current = false;
      grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    }
  });
  const move = (months: number) => {
    focusing.current = true;
    onCursor(addMonthsToMonth(cursor, months));
  };
  const labels = names(year);
  return (
    <table
      ref={grid}
      role="grid"
      aria-labelledby={headingId}
      className="mt-1 w-full border-separate border-spacing-1"
      onKeyDown={(event) => {
        const inRow = (cursor.month - 1) % 3;
        const moves: Record<string, number> = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: -3,
          ArrowDown: 3,
          Home: -inRow,
          End: 2 - inRow,
          PageUp: -12,
          PageDown: 12,
        };
        const amount = moves[event.key];
        if (amount !== undefined) {
          event.preventDefault();
          move(amount);
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!isMonthOutOfRange(cursor, min, max)) onPick(cursor);
        }
      }}
    >
      <tbody>
        {[0, 3, 6, 9].map((start) => (
          <tr key={start}>
            {labels.slice(start, start + 3).map((label, offset) => {
              const parts = { year, month: start + offset + 1 };
              const value = formatIsoMonth(parts);
              const off = isMonthOutOfRange(parts, min, max);
              return (
                <td
                  key={value}
                  role="gridcell"
                  aria-selected={value === selected}
                  aria-current={
                    value === formatIsoMonth(current) ? "date" : undefined
                  }
                  aria-disabled={off || undefined}
                  tabIndex={value === formatIsoMonth(cursor) ? 0 : -1}
                  className={cn(
                    "h-11 first-letter:uppercase pointer-fine:h-8",
                    cell(
                      value === selected,
                      value === formatIsoMonth(current),
                      off,
                    ),
                  )}
                  onClick={() => {
                    if (!off) onPick(parts);
                  }}
                >
                  <span aria-hidden="true">{label.short}</span>
                  <span className="sr-only">{label.full}</span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The panel of a date field, following the ARIA date picker dialog pattern. */
export function DatePanel({
  value,
  min,
  max,
  clearable,
  inline = false,
  headingId,
  onSelect,
  onClear,
  onClose,
}: {
  value: string;
  min?: string;
  max?: string;
  clearable: boolean;
  /** Part of the page instead of a panel: it neither holds Tab nor takes the focus. */
  inline?: boolean;
  headingId: string;
  onSelect: (value: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("Shared");
  const locale = useLocale();
  const [today] = useState(todayParts);
  const selected = parseIsoDate(value);
  const [cursor, setCursor] = useState<DateParts>(
    () => selected ?? clampIsoDate(today, min, max),
  );
  const [step, setStep] = useState<"days" | "months">("days");
  const weekStart = useMemo(() => firstDayOfWeek(locale), [locale]);
  const grid = useRef<HTMLTableElement>(null);
  const focusing = useRef(!inline);
  const keys = usePanelKeys(onClose, inline);
  useEffect(() => {
    if (focusing.current && step === "days") {
      focusing.current = false;
      grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    }
  });
  const format = useMemo(
    () => ({
      heading: new Intl.DateTimeFormat(locale, {
        month: "long",
        year: "numeric",
        ...utc,
      }),
      full: new Intl.DateTimeFormat(locale, { dateStyle: "full", ...utc }),
      weekdayShort: new Intl.DateTimeFormat(locale, {
        weekday: "narrow",
        ...utc,
      }),
      weekdayLong: new Intl.DateTimeFormat(locale, {
        weekday: "long",
        ...utc,
      }),
      year: new Intl.DateTimeFormat(locale, { year: "numeric", ...utc }),
    }),
    [locale],
  );
  const days = monthGrid(cursor.year, cursor.month, weekStart);
  const weeks = [0, 7, 14, 21, 28, 35].map((start) =>
    days.slice(start, start + 7),
  );
  const moveTo = (next: DateParts) => {
    focusing.current = true;
    setCursor(next);
  };
  const off = (date: DateParts) => isOutOfRange(formatIsoDate(date), min, max);
  const todayOff = off(today);
  const previousMonth = addMonthsToMonth(cursor, -1);
  const nextMonth = addMonthsToMonth(cursor, 1);

  return (
    <div className="p-1.5" onKeyDown={keys}>
      {step === "days" ? (
        <>
          <Header
            headingId={headingId}
            label={format.heading.format(displayInstant(cursor))}
            labelButton={{
              aria: t("calendarChooseMonth"),
              onClick: () => setStep("months"),
            }}
            previousLabel={t("calendarPreviousMonth")}
            nextLabel={t("calendarNextMonth")}
            previousDisabled={isMonthOutOfRange(previousMonth, min, max)}
            nextDisabled={isMonthOutOfRange(nextMonth, min, max)}
            previous={() => setCursor(addMonths(cursor, -1))}
            next={() => setCursor(addMonths(cursor, 1))}
          />
          <table
            ref={grid}
            role="grid"
            aria-labelledby={headingId}
            className="mt-1 w-full border-collapse"
            onKeyDown={(event) => {
              const weekday = (dayOfWeek(cursor) - weekStart + 7) % 7;
              const key = event.key;
              const target =
                key === "ArrowLeft"
                  ? addDays(cursor, -1)
                  : key === "ArrowRight"
                    ? addDays(cursor, 1)
                    : key === "ArrowUp"
                      ? addDays(cursor, -7)
                      : key === "ArrowDown"
                        ? addDays(cursor, 7)
                        : key === "Home"
                          ? addDays(cursor, -weekday)
                          : key === "End"
                            ? addDays(cursor, 6 - weekday)
                            : key === "PageUp"
                              ? addMonths(cursor, event.shiftKey ? -12 : -1)
                              : key === "PageDown"
                                ? addMonths(cursor, event.shiftKey ? 12 : 1)
                                : null;
              if (target) {
                event.preventDefault();
                moveTo(target);
              } else if (key === "Enter" || key === " ") {
                event.preventDefault();
                if (!off(cursor)) onSelect(formatIsoDate(cursor));
              }
            }}
          >
            <thead>
              <tr>
                {weeks[0]!.map((date) => (
                  <th
                    key={date.day}
                    scope="col"
                    abbr={format.weekdayLong.format(displayInstant(date))}
                    className="h-7 text-center text-xs font-medium text-muted-foreground first-letter:uppercase"
                  >
                    {format.weekdayShort.format(displayInstant(date))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={formatIsoDate(week[0]!)}>
                  {week.map((date) => {
                    const iso = formatIsoDate(date);
                    const outside = date.month !== cursor.month;
                    const disabled = off(date);
                    return (
                      <td
                        key={iso}
                        role="gridcell"
                        aria-label={format.full.format(displayInstant(date))}
                        aria-selected={iso === value}
                        aria-current={
                          iso === formatIsoDate(today) ? "date" : undefined
                        }
                        aria-disabled={disabled || undefined}
                        tabIndex={iso === formatIsoDate(cursor) ? 0 : -1}
                        className={cn(
                          "h-11 pointer-fine:h-8 pointer-fine:w-9",
                          cell(
                            iso === value,
                            iso === formatIsoDate(today),
                            disabled,
                          ),
                          outside &&
                            iso !== value &&
                            !disabled &&
                            "text-muted-foreground",
                        )}
                        onClick={() => {
                          if (!disabled) onSelect(iso);
                        }}
                      >
                        {date.day}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <Footer>
            <button
              type="button"
              className={fieldPanelAction}
              disabled={todayOff}
              onClick={() => onSelect(formatIsoDate(today))}
            >
              {t("calendarToday")}
            </button>
            {clearable && (
              <button
                type="button"
                className={fieldPanelAction}
                disabled={!value}
                onClick={onClear}
              >
                {t("calendarClear")}
              </button>
            )}
          </Footer>
        </>
      ) : (
        <>
          <Header
            headingId={headingId}
            label={format.year.format(displayInstant(cursor))}
            previousLabel={t("calendarPreviousYear")}
            nextLabel={t("calendarNextYear")}
            previousDisabled={
              !!min && cursor.year - 1 < Number(min.slice(0, 4))
            }
            nextDisabled={!!max && cursor.year + 1 > Number(max.slice(0, 4))}
            previous={() => setCursor(addMonths(cursor, -12))}
            next={() => setCursor(addMonths(cursor, 12))}
          />
          <MonthGrid
            year={cursor.year}
            cursor={cursor}
            selected={value.slice(0, 7)}
            current={today}
            min={min}
            max={max}
            headingId={headingId}
            autoFocus
            onCursor={(next) =>
              setCursor({
                ...next,
                day: Math.min(cursor.day, daysInMonth(next.year, next.month)),
              })
            }
            onPick={(month) => {
              focusing.current = true;
              setCursor(
                clampIsoDate(
                  {
                    ...month,
                    day: Math.min(
                      cursor.day,
                      daysInMonth(month.year, month.month),
                    ),
                  },
                  min,
                  max,
                ),
              );
              setStep("days");
            }}
          />
        </>
      )}
    </div>
  );
}

/** The panel of a month field: a year and its twelve months. */
export function MonthPanel({
  value,
  min,
  max,
  clearable,
  headingId,
  onSelect,
  onClear,
  onClose,
}: {
  value: string;
  min?: string;
  max?: string;
  clearable: boolean;
  headingId: string;
  onSelect: (value: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("Shared");
  const locale = useLocale();
  const [today] = useState(todayParts);
  const [cursor, setCursor] = useState<MonthParts>(
    () => parseIsoMonth(value) ?? { year: today.year, month: today.month },
  );
  const keys = usePanelKeys(onClose);
  const yearLabel = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    ...utc,
  }).format(displayInstant({ ...cursor, day: 1 }));
  const thisMonth = formatIsoMonth(today);
  return (
    <div className="p-1.5" onKeyDown={keys}>
      <Header
        headingId={headingId}
        label={yearLabel}
        previousLabel={t("calendarPreviousYear")}
        nextLabel={t("calendarNextYear")}
        previousDisabled={!!min && cursor.year - 1 < Number(min.slice(0, 4))}
        nextDisabled={!!max && cursor.year + 1 > Number(max.slice(0, 4))}
        previous={() => setCursor({ ...cursor, year: cursor.year - 1 })}
        next={() => setCursor({ ...cursor, year: cursor.year + 1 })}
      />
      <MonthGrid
        year={cursor.year}
        cursor={cursor}
        selected={value}
        current={today}
        min={min}
        max={max}
        headingId={headingId}
        autoFocus
        onCursor={setCursor}
        onPick={(month) => onSelect(formatIsoMonth(month))}
      />
      <Footer>
        <button
          type="button"
          className={fieldPanelAction}
          disabled={isOutOfRange(thisMonth, min, max)}
          onClick={() => onSelect(thisMonth)}
        >
          {t("calendarThisMonth")}
        </button>
        {clearable && (
          <button
            type="button"
            className={fieldPanelAction}
            disabled={!value}
            onClick={onClear}
          >
            {t("calendarClear")}
          </button>
        )}
      </Footer>
    </div>
  );
}

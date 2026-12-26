"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { switchKeyframes } from "@/lib/motion";
import { useChangeMotion } from "@/lib/use-change-motion";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { MonthPanel } from "./calendar-panel";
import { FloatingPanel } from "./floating-panel";

/**
 * Level 3, the period, the same on every page: the arrows go to the neighbouring months and the name
 * opens a year with its twelve months. It has no frame because it belongs to what it changes: the
 * top of the night block (`Anchor` with `period`) or the title line of a section.
 *
 * `month` is a valid YYYY-MM. Build the links in one of two ways:
 * - `basePath?` + `searchParams?` + `param?="month"`: pass the page's own searchParams and every
 *   other parameter survives, including repeated ones. Without `basePath`, the link is relative.
 * - `href={(month) => string}`: full control; takes precedence over the options above.
 * `min?`/`max?` (YYYY-MM) turn off the arrow beyond that limit.
 */
export type MonthSearchParams = Readonly<
  Record<string, string | readonly string[] | undefined>
>;

function shiftMonth(month: string, delta: number) {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1;
  const date = new Date(Date.UTC(year, index + delta, 15));
  return date.toISOString().slice(0, 7);
}

function queryHref(
  month: string,
  basePath: string,
  searchParams: MonthSearchParams,
  param: string,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === param || value === undefined) continue;
    for (const item of typeof value === "string" ? [value] : value)
      query.append(key, item);
  }
  query.set(param, month);
  return `${basePath}?${query}`;
}

export function MonthSwitcher({
  month,
  href,
  basePath = "",
  searchParams = {},
  param = "month",
  min,
  max,
  heading = false,
  quiet = false,
  className,
}: {
  month: string;
  href?: (month: string) => string;
  basePath?: string;
  searchParams?: MonthSearchParams;
  param?: string;
  min?: string;
  max?: string;
  /** Beside the title of a page (`after` of `PageHeader`): larger, whole from `sm` on. */
  heading?: boolean;
  /** Where the title already names the month: only the arrows and the way to the year. */
  quiet?: boolean;
  className?: string;
}) {
  const t = useTranslations("Shared");
  const format = useFormatter();
  const router = useRouter();
  const ready = useHydrated();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const name = (value: string, style: "long" | "short" = "long") =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: style,
      year: "numeric",
      timeZone: "UTC",
    });
  const target = (value: string) =>
    href?.(value) ?? queryHref(value, basePath, searchParams, param);
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const label = useChangeMotion<HTMLTimeElement, string>(
    month,
    (before) => switchKeyframes(month > before ? 1 : -1),
    "enter",
  );
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const arrow =
    "flex size-11 shrink-0 items-center justify-center rounded-control pointer-fine:size-9 [&_svg]:size-4";
  const link = cn(
    arrow,
    heading && "max-sm:w-9",
    "text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  );
  const off = cn(
    arrow,
    heading && "max-sm:w-9",
    "text-muted-foreground opacity-40",
  );
  return (
    <nav
      aria-label={t("monthNavigation")}
      data-control="period"
      className={cn("inline-flex max-w-full items-center", className)}
    >
      {min && previous < min ? (
        <span aria-hidden="true" className={off}>
          <ChevronLeft />
        </span>
      ) : (
        <Link
          href={target(previous)}
          scroll={false}
          aria-label={t("monthPrevious", { month: name(previous) })}
          className={link}
        >
          <ChevronLeft aria-hidden="true" />
        </Link>
      )}
      <button
        ref={(element) => {
          trigger.current = element;
          setAnchor(element);
        }}
        type="button"
        disabled={!ready}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={`${id}-hint`}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex min-h-11 min-w-0 items-center gap-1 rounded-control px-2 text-[13px] leading-5 font-semibold text-foreground transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-9",
          heading && "gap-1.5 px-1 text-base",
          quiet && "min-w-11 justify-center pointer-fine:min-w-9",
        )}
      >
        <time
          ref={label}
          dateTime={month}
          aria-current="date"
          className={cn(
            "block truncate first-letter:uppercase",
            quiet && "sr-only",
          )}
        >
          <span
            className={cn(
              "hidden",
              heading ? "sm:inline" : "@min-[19rem]:inline",
            )}
          >
            {name(month)}
          </span>
          <span className={heading ? "sm:hidden" : "@min-[19rem]:hidden"}>
            {name(month, "short")}
          </span>
        </time>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      <span id={`${id}-hint`} hidden>
        {t("calendarChooseMonth")}
      </span>
      {max && next > max ? (
        <span aria-hidden="true" className={off}>
          <ChevronRight />
        </span>
      ) : (
        <Link
          href={target(next)}
          scroll={false}
          aria-label={t("monthNext", { month: name(next) })}
          className={link}
        >
          <ChevronRight aria-hidden="true" />
        </Link>
      )}
      {open && anchor && (
        <FloatingPanel
          anchor={anchor}
          label={t("calendarChooseMonth")}
          className="w-72"
          onDismiss={() => setOpen(false)}
        >
          <MonthPanel
            value={month}
            min={min}
            max={max}
            clearable={false}
            headingId={`${id}-year`}
            onSelect={(value) => {
              close();
              if (value !== month)
                router.push(target(value), { scroll: false });
            }}
            onClear={close}
            onClose={close}
          />
        </FloatingPanel>
      )}
    </nav>
  );
}

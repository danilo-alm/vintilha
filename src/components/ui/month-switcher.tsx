import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Compact month navigation: previous, month in full, next. Server Component (no "use client"), and
 * it also renders inside Client Components. Links keep the scroll position.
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
  className,
}: {
  month: string;
  href?: (month: string) => string;
  basePath?: string;
  searchParams?: MonthSearchParams;
  param?: string;
  min?: string;
  max?: string;
  className?: string;
}) {
  const t = useTranslations("Shared");
  const format = useFormatter();
  const name = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const target = (value: string) =>
    href?.(value) ?? queryHref(value, basePath, searchParams, param);
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const arrow =
    "flex size-11 shrink-0 items-center justify-center rounded-lg pointer-fine:size-8 [&_svg]:size-4";
  const link = cn(
    arrow,
    "text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
  );
  const off = cn(arrow, "text-muted-foreground opacity-40");
  return (
    <nav
      aria-label={t("monthNavigation")}
      className={cn(
        "inline-flex max-w-full items-center rounded-lg border border-divider bg-card",
        className,
      )}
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
      <time
        dateTime={month}
        aria-current="date"
        className="min-w-0 flex-1 px-1 text-center text-[13px] leading-5 font-medium tabular-nums first-letter:uppercase sm:min-w-36"
      >
        {name(month)}
      </time>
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
    </nav>
  );
}

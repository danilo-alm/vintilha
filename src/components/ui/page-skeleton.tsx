import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  areaList,
  areaRow,
  areaScroller,
  areaStrip,
  areaTop,
} from "./area-strip";
import { Card } from "./card";
import { PeriodBar } from "./period-bar";
import { Skeleton } from "./skeleton";

/**
 * Building blocks for loading screens: `loading.tsx` on the server and the first read of a screen in
 * the browser, so this module stays usable from both. Each block copies the box model of the
 * component it stands in for, so the real content replaces it without moving the page.
 */

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

// Cycled so that a list does not read as a stack of identical bars.
const titleWidths = ["w-2/5", "w-1/2", "w-1/3", "w-3/5", "w-2/5", "w-1/2"];
const metaWidths = ["w-1/3", "w-1/4", "w-2/5", "w-1/4", "w-1/3", "w-2/5"];
const pick = (list: string[], index: number) => list[index % list.length];

/** Root of every loading screen; `data-page-skeleton` makes it appear without the page entrance. */
export function PageSkeleton({ children }: { children: ReactNode }) {
  const t = useTranslations("IdentityFlow");
  return (
    <div data-page-skeleton role="status" aria-live="polite">
      <span className="sr-only">{t("pending")}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const lineSizes = {
  xs: "h-4 [&>*]:h-2.5", // text-xs leading-4
  sm: "h-5 [&>*]:h-3", // text-[13px] or text-sm, leading-5
  base: "h-6 [&>*]:h-4", // text-base or text-lg, leading-6
  xl: "h-7 [&>*]:h-5", // text-xl leading-7
  "2xl": "h-8 [&>*]:h-6", // text-2xl leading-8
  "3xl": "h-9 [&>*]:h-7", // text-3xl leading-9
} as const;

/** One line of text: takes the line's full height and shows a thinner bar. Width goes in `className`. */
export function SkeletonLine({
  size = "sm",
  className,
}: {
  size?: keyof typeof lineSizes;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex max-w-full min-w-0 items-center",
        lineSizes[size],
        className,
      )}
    >
      <Skeleton className="w-full" />
    </div>
  );
}

export function SkeletonButton({
  size = "md",
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <Skeleton
      className={cn(
        "h-11 shrink-0 rounded-control",
        size === "md" ? "pointer-fine:h-9" : "pointer-fine:h-8",
        className,
      )}
    />
  );
}

/** Text link beside a title or under a metric. */
export function SkeletonLink({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex min-h-11 w-10 items-center pointer-fine:min-h-6",
        className,
      )}
    >
      <Skeleton className="h-2.5 w-full" />
    </div>
  );
}

export function SkeletonBadge({ className }: { className?: string }) {
  return <Skeleton className={cn("h-5 w-14 shrink-0", className)} />;
}

export function SkeletonTile({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <Skeleton
      className={cn(
        "shrink-0",
        size === "sm" && "size-7 rounded-md",
        size === "md" && "size-8 rounded-lg",
        size === "lg" && "size-11 rounded-lg",
        className,
      )}
    />
  );
}

export function SkeletonMeter({ className }: { className?: string }) {
  return <Skeleton className={cn("h-1.5 w-full rounded-full", className)} />;
}

/** Institution mark and text beside the title, as on account and card detail pages. */
export function SkeletonIdentityMeta({
  className = "w-56",
}: {
  className?: string;
}) {
  return (
    <>
      <Skeleton className="size-5 shrink-0" />
      <SkeletonLine className={className} />
    </>
  );
}

/** Same frame as `PageHeader`; the title is always there, the other slots only when the page has them. */
export function SkeletonHeader({
  title = "w-48",
  back = false,
  meta,
  actions,
}: {
  title?: string;
  back?: boolean;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5">
      {back && (
        <div className="mb-1 flex min-h-11 items-center pointer-fine:min-h-7">
          <Skeleton className="h-3 w-24" />
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-[1_1_auto] sm:flex-1 sm:basis-72">
          <SkeletonLine size="2xl" className={title} />
          {meta && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

/** Same frame as `SegmentedNav`. `widths` holds one label width per item. */
export function SkeletonSegmented({
  widths,
  className,
}: {
  widths: string[];
  className?: string;
}) {
  return (
    <div className={cn("max-w-full min-w-0", className)}>
      <div className="flex w-fit max-w-full gap-0.5 overflow-hidden rounded-control bg-subtle p-0.5">
        {widths.map((width, index) => (
          <div
            key={index}
            className="flex min-h-10 shrink-0 items-center px-3 pointer-fine:min-h-8"
          >
            <Skeleton className={cn("h-3", width)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Same frame as `FilterNav`. `widths` holds one chip width per item, after the filter icon. */
export function SkeletonFilters({
  widths,
  className,
}: {
  widths: string[];
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5 overflow-hidden", className)}>
      <Skeleton className="me-0.5 size-4 shrink-0" />
      {widths.map((width, index) => (
        <SkeletonButton key={index} size="sm" className={width} />
      ))}
    </div>
  );
}

/** Same frame as `AreaNav`, at the top of the page. */
export function SkeletonAreaNav({
  widths,
  className = areaTop,
}: {
  widths: string[];
  className?: string;
}) {
  return (
    <div data-skeleton-area="" className={cn(areaStrip, className)}>
      <div className={areaScroller}>
        <div className={areaList}>
          {widths.map((width, index) => (
            <div key={index} className="flex min-h-11 shrink-0 items-center">
              <Skeleton className={cn("h-3.5", width)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Same frame as `AreaHead`; it is not repeated in the page that comes in with the finger. */
export function SkeletonAreaHead({
  title,
  widths,
  actions,
  period,
}: {
  title: string;
  widths: string[];
  actions?: ReactNode;
  period?: ReactNode;
}) {
  return (
    <div data-skeleton-area="" className="mb-3 sm:mb-4">
      <SkeletonHeader title={title} actions={actions} />
      <div className={areaRow}>
        <SkeletonAreaNav widths={widths} className="flex-1" />
        {period && <div className="shrink-0 max-sm:hidden">{period}</div>}
      </div>
    </div>
  );
}

/** Same frame as `MonthSwitcher`: the arrows' place, and the month between them. */
export function SkeletonMonthSwitcher() {
  const arrow = "size-11 shrink-0 pointer-fine:size-9";
  return (
    <div className="inline-flex max-w-full items-center">
      <span className={arrow} />
      <Skeleton className="mx-1 h-3 w-28" />
      <span className={arrow} />
    </div>
  );
}

/** Same frame as `PeriodBar`. */
export function SkeletonPeriodBar({ children }: { children?: ReactNode }) {
  return <PeriodBar period={<SkeletonMonthSwitcher />}>{children}</PeriodBar>;
}

/** Same frame as `MetricCard`. The highlighted variant stays neutral here: nothing is known yet. */
export function SkeletonMetric({
  detail = false,
  link = false,
  className,
}: {
  detail?: boolean;
  link?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-1 p-4", className)}>
      <SkeletonLine className="w-20" />
      <SkeletonLine size="xl" className="w-3/4" />
      {detail && <SkeletonLine size="xs" className="w-1/2" />}
      {link && <SkeletonLink className="mt-auto w-16" />}
    </Card>
  );
}

/** Same night block as `Anchor`: the figure, its bar and the parts written under it. */
export function SkeletonAnchor({
  figures = 1,
  lines = 3,
  period = false,
  className,
}: {
  figures?: 1 | 2;
  /** How many parts under the bar; one count per figure when they differ. */
  lines?: number | readonly number[];
  /** `true` for the month alone; or what stands on its right. */
  period?: boolean | ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "night min-w-0 rounded-xl border border-outline bg-card",
        className,
      )}
    >
      {period && (
        <SkeletonPeriodBar>{period !== true && period}</SkeletonPeriodBar>
      )}
      <div
        className={cn(
          "p-4 sm:p-5",
          period && "pt-3 sm:pt-4",
          figures === 2 && "grid gap-x-12 gap-y-6 lg:grid-cols-2",
        )}
      >
        {times(figures).map((figure) => (
          <div
            key={figure}
            className="min-w-0 not-first:border-divider max-lg:not-first:border-t max-lg:not-first:pt-6"
          >
            <div className="flex h-6 items-center">
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex h-11 items-center">
              <Skeleton className="h-8 w-52 max-w-full" />
            </div>
            <Skeleton className="mt-2 h-2.5 w-full rounded-sm" />
            <div className="mt-2">
              {times(
                typeof lines === "number" ? lines : (lines[figure] ?? 0),
              ).map((line) => (
                <div
                  key={line}
                  className="flex min-h-11 items-center justify-between gap-3 pointer-fine:min-h-8"
                >
                  <SkeletonLine className={pick(metaWidths, line)} />
                  <SkeletonLine className="w-20 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Same frame as `Sum`: the lines, the rule and the total. */
export function SkeletonSum({ lines }: { lines: number }) {
  return (
    <>
      {times(lines).map((item) => (
        <div
          key={item}
          className="flex min-h-11 items-center justify-between gap-3 pointer-fine:min-h-9"
        >
          <SkeletonLine className={cn("ms-5", pick(metaWidths, item))} />
          <SkeletonLine className="w-24 shrink-0" />
        </div>
      ))}
      <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-divider pt-2.5">
        <SkeletonLine className="ms-5 w-20" />
        <SkeletonLine size="3xl" className="w-40 shrink-0" />
      </div>
    </>
  );
}

/** Same as `Stat` inside a `StatGrid`. */
export function SkeletonStats({
  count,
  emphasis = false,
  className,
}: {
  count: number;
  emphasis?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-x-4 gap-y-3", className)}>
      {times(count).map((item) => (
        <div key={item} className="min-w-0">
          <SkeletonLine size="xs" className="w-14" />
          <div className="mt-0.5 flex h-5 items-center">
            <Skeleton
              className={cn("max-w-full", emphasis ? "h-4 w-24" : "h-3 w-16")}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Same frame as `CollectionCard`: identity, primary reading and optional footer. */
export function SkeletonCollectionCard({
  badge = false,
  footer = false,
  primary,
}: {
  badge?: boolean;
  footer?: boolean;
  primary?: ReactNode;
}) {
  return (
    <Card className="flex h-full min-w-0 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start gap-1.5">
              <SkeletonLine className="w-1/2" />
              {badge && <SkeletonBadge />}
            </div>
            <SkeletonLine size="xs" className="mt-0.5 w-3/4" />
          </div>
        </div>
        <div className="min-w-0">
          {primary ?? (
            <>
              <SkeletonLine size="xs" className="w-12" />
              <SkeletonLine size="2xl" className="mt-0.5 w-2/5 min-w-32" />
            </>
          )}
        </div>
        {footer && (
          <div className="mt-auto min-w-0">
            <SkeletonLine size="xs" className="w-1/2" />
          </div>
        )}
      </div>
    </Card>
  );
}

/** A grid of collection cards; `className` carries the same grid classes as the real page. */
export function SkeletonCollectionGrid({
  count = 4,
  className = "grid gap-3 md:grid-cols-2",
  ...card
}: {
  count?: number;
  className?: string;
} & Parameters<typeof SkeletonCollectionCard>[0]) {
  return (
    <div className={className}>
      {times(count).map((item) => (
        <SkeletonCollectionCard key={item} {...card} />
      ))}
    </div>
  );
}

/** Same frame as `Panel`. */
export function SkeletonPanel({
  title = "w-32",
  flush = false,
  actions,
  className,
  children,
}: {
  title?: string;
  flush?: boolean;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <Card className="h-full overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-2">
          <div className="flex min-h-6 min-w-0 flex-1 basis-auto items-center">
            <SkeletonLine className={title} />
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
        {children !== undefined && (
          <div className={flush ? undefined : "px-4 pb-4"}>{children}</div>
        )}
      </Card>
    </div>
  );
}

/** Same frame as `Section`: title above content, no card. */
export function SkeletonSection({
  title = "w-36",
  actions,
  className = "mt-6",
  children,
}: {
  title?: string;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-[1_1_auto]">
          <SkeletonLine className={title} />
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {children}
    </div>
  );
}

/** Compact list rows, as in flush panels: what it is on the left, the reading on the right. */
export function SkeletonRows({
  count = 4,
  lead,
  meta = true,
  value = true,
  meter = false,
  dense = false,
  className,
}: {
  count?: number;
  lead?: "sm" | "md";
  meta?: boolean;
  /** `true` for an amount; or any node, such as a row's action. */
  value?: boolean | ReactNode;
  meter?: boolean;
  dense?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("rows", className)}>
      {times(count).map((item) => (
        <div
          key={item}
          className={cn("min-h-11 px-4", dense ? "py-2" : "py-2.5")}
        >
          <div className="flex items-center gap-2.5">
            {lead && <SkeletonTile size={lead} />}
            <div className="min-w-0 flex-1">
              <SkeletonLine className={pick(titleWidths, item)} />
              {meta && (
                <SkeletonLine size="xs" className={pick(metaWidths, item)} />
              )}
            </div>
            {value === true ? (
              <SkeletonLine className="w-16 shrink-0" />
            ) : (
              value || null
            )}
          </div>
          {meter && <SkeletonMeter className="mt-1.5" />}
        </div>
      ))}
    </div>
  );
}

/** Same frame and grid as `EntryList`, including where the amount sits on narrow screens. */
export function SkeletonEntryList({
  count = 8,
  bare = false,
}: {
  count?: number;
  /** Without its own card, inside another one. */
  bare?: boolean;
}) {
  const rows = times(count).map((item) => (
    <div
      key={item}
      className="flex min-w-0 items-center gap-x-3 border-b border-divider py-2.5 last:border-b-0"
    >
      <div className="w-9 shrink-0 sm:w-24">
        <SkeletonLine size="base" className="w-6" />
        <SkeletonLine size="xs" className="w-8 sm:w-14" />
      </div>
      <div className="min-w-0 flex-1">
        <SkeletonLine className={pick(titleWidths, item)} />
        <SkeletonLine className={pick(metaWidths, item)} />
      </div>
      <SkeletonLine className="w-20 shrink-0" />
    </div>
  ));
  return bare ? (
    <div>{rows}</div>
  ) : (
    <Card className="px-4 py-1 sm:px-6">{rows}</Card>
  );
}

const barHeights = [
  "h-[42%]",
  "h-[68%]",
  "h-[35%]",
  "h-[78%]",
  "h-[54%]",
  "h-[88%]",
  "h-[47%]",
  "h-[63%]",
];

/** `className` carries the height of the real chart box (h-36, h-44, h-56). */
export function SkeletonChart({
  variant = "bars",
  className = "h-56",
}: {
  variant?: "bars" | "area";
  className?: string;
}) {
  if (variant === "area")
    return <Skeleton className={cn("w-full rounded-lg", className)} />;
  return (
    <div
      className={cn(
        "flex min-w-0 items-end gap-2 border-b border-divider sm:gap-3",
        className,
      )}
    >
      {barHeights.map((height) => (
        <Skeleton
          key={height}
          className={cn("min-w-0 flex-1 rounded-b-none", height)}
        />
      ))}
    </div>
  );
}

/** Uses the real `.data-table` styles; `minWidth` is the same as the page's table. */
export function SkeletonTable({
  columns,
  rows = 4,
  subline = false,
  minWidth,
}: {
  columns: number;
  rows?: number;
  subline?: boolean;
  minWidth?: string;
}) {
  const others = times(columns - 1);
  return (
    <div className="pointer-events-none relative overflow-hidden">
      <table className={cn("data-table", minWidth)}>
        <thead>
          <tr>
            <th>
              <SkeletonLine size="xs" className="w-16" />
            </th>
            {others.map((column) => (
              <th key={column} className="num">
                <SkeletonLine size="xs" className="ms-auto w-12" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times(rows).map((row) => (
            <tr key={row}>
              <th>
                <SkeletonLine className="w-28" />
                {subline && <SkeletonLine size="xs" className="w-16" />}
              </th>
              {others.map((column) => (
                <td key={column} className="num">
                  <SkeletonLine className="ms-auto w-16" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Same as `Field`: label and control. */
export function SkeletonField({
  label = "w-20",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex min-h-5 items-center">
        <Skeleton className={cn("h-3", label)} />
      </div>
      <Skeleton className="h-11 w-full rounded-lg pointer-fine:h-9" />
    </div>
  );
}

export function SkeletonForm({
  fields = 3,
  className = "space-y-3",
  submit = "w-24",
}: {
  fields?: number;
  className?: string;
  submit?: string;
}) {
  return (
    <>
      <div className={className}>
        {times(fields).map((item) => (
          <SkeletonField key={item} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SkeletonButton className={submit} />
      </div>
    </>
  );
}

/** Routes that open a form as soon as they load: the page behind it, with the form in its place. */
export function SkeletonFormPage({
  width = "max-w-xl",
  fields = 4,
  formClassName,
}: {
  width?: string;
  fields?: number;
  formClassName?: string;
}) {
  return (
    <PageSkeleton>
      <div className={width}>
        <SkeletonHeader back />
        <Card className="p-5">
          <SkeletonForm fields={fields} className={formClassName} />
        </Card>
      </div>
    </PageSkeleton>
  );
}

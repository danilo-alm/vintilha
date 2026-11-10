"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Card } from "./card";
import { Skeleton } from "./skeleton";
import { cn } from "@/lib/utils";

const times = (count: number) => Array.from({ length: count }, (_, i) => i);
const titleWidths = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const metaWidths = ["w-1/3", "w-1/4", "w-2/5"];
const pick = (values: string[], index: number) => values[index % values.length];

/** Client equivalent of PageSkeleton for query-backed route fallbacks. */
export function PageSkeletonClient({ children }: { children: ReactNode }) {
  const t = useTranslations("IdentityFlow");
  return (
    <div data-page-skeleton role="status" aria-live="polite">
      <span className="sr-only">{t("pending")}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const lineSizes = {
  xs: "h-4 [&>*]:h-2.5",
  sm: "h-5 [&>*]:h-3",
  xl: "h-7 [&>*]:h-5",
  "2xl": "h-8 [&>*]:h-6",
} as const;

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
        "h-11 shrink-0 rounded-lg",
        size === "md" ? "pointer-fine:h-9" : "pointer-fine:h-8",
        className,
      )}
    />
  );
}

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

export function SkeletonHeader({
  title = "w-48",
  actions,
}: {
  title?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <SkeletonLine size="2xl" className={title} />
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

export function SkeletonSegmented({ widths }: { widths: string[] }) {
  return (
    <div>
      <div className="flex max-w-full w-fit overflow-hidden gap-0.5 rounded-lg bg-subtle p-0.5">
        {widths.map((width, index) => (
          <div
            key={index}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 pointer-fine:min-h-7"
          >
            <Skeleton className={cn("h-3", width)} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonMetric({
  link = false,
  className,
}: {
  link?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-1.5 p-3.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <SkeletonLine size="xs" className="w-20" />
        <Skeleton className="size-7 shrink-0 rounded-md" />
      </div>
      <SkeletonLine size="xl" className="w-3/4" />
      {link && <SkeletonLink className="mt-auto w-16" />}
    </Card>
  );
}

export function SkeletonCollectionGrid({
  footer = false,
}: {
  footer?: boolean;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {times(4).map((item) => (
        <Card
          key={item}
          className="flex h-full min-w-0 flex-col overflow-hidden"
        >
          <Skeleton className="h-1 shrink-0 rounded-none" />
          <div className="flex flex-1 flex-col gap-3 p-3.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <SkeletonLine className="w-1/2" />
                <SkeletonLine size="xs" className="mt-0.5 w-3/4" />
              </div>
            </div>
            <div className="min-w-0">
              <SkeletonLine size="xs" className="w-12" />
              <SkeletonLine size="2xl" className="mt-0.5 w-2/5 min-w-32" />
            </div>
            {footer && (
              <div className="mt-auto min-w-0 border-t border-divider pt-2">
                <SkeletonLine size="xs" className="w-1/2" />
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function SkeletonEntryList({ count = 8 }: { count?: number }) {
  return (
    <div className="divide-y divide-divider overflow-hidden rounded-xl border border-divider bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
      {times(count).map((item) => (
        <div
          key={item}
          className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)_fit-content(50%)] items-start gap-x-3 gap-y-1 px-3 py-3 sm:grid-cols-[2rem_minmax(0,1fr)_fit-content(40%)_1rem] sm:px-4"
        >
          <div className="row-span-2">
            <Skeleton className="size-8 shrink-0 rounded-lg" />
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <SkeletonLine className={pick(titleWidths, item)} />
          </div>
          <div className="col-start-2 min-w-0">
            <SkeletonLine size="xs" className={pick(metaWidths, item)} />
          </div>
          <div className="col-start-3 row-start-2 min-w-0 sm:row-span-2 sm:row-start-1">
            <SkeletonLine className="ms-auto w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

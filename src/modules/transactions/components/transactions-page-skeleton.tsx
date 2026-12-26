"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonMonthSwitcher,
  SkeletonButton,
  SkeletonAreaHead,
  SkeletonAnchor,
  SkeletonEntryList,
  SkeletonTile,
} from "@/components/ui/page-skeleton";
import { useNoMovementsYet } from "@/lib/empty-space";
import { Skeleton } from "@/components/ui/skeleton";

export function TransactionsPageSkeleton() {
  const empty = useNoMovementsYet();
  // The frame of `EmptyState`, which is the whole screen while there is nothing to list.
  if (empty)
    return (
      <PageSkeleton>
        <SkeletonAreaHead title="w-44" widths={["w-24", "w-22"]} />
        <Card className="flex flex-col items-center gap-2 px-4 py-7">
          <SkeletonTile size="lg" />
          <SkeletonLine className="mt-1 w-56" />
          <SkeletonLine className="w-80" />
          <SkeletonButton className="mt-2 w-32" />
        </Card>
      </PageSkeleton>
    );
  return (
    <PageSkeleton>
      <SkeletonAreaHead
        title="w-44"
        widths={["w-24", "w-22"]}
        period={<SkeletonMonthSwitcher />}
        actions={
          <>
            <SkeletonButton className="w-36 max-sm:hidden" />
            <SkeletonButton className="w-36 max-sm:hidden" />
            <SkeletonButton className="w-44 max-sm:hidden" />
          </>
        }
      />
      <div className="flex flex-col gap-3 sm:gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
        <SkeletonLine className="my-3 w-36 sm:hidden" />
        <div className="flex items-center gap-2 overflow-hidden max-sm:order-2 xl:col-span-2">
          <Skeleton className="h-11 w-82.5 rounded-lg max-sm:hidden" />
          {["w-24", "w-28", "w-32", "w-20"].map((width) => (
            <SkeletonButton key={width} size="sm" className={width} />
          ))}
        </div>
        <Card
          data-skeleton-list=""
          className="order-3 px-4 pt-1 pb-1 sm:px-6 sm:pt-2.5 xl:order-none"
        >
          <div className="flex min-h-11 items-center border-b border-foreground">
            <SkeletonLine className="w-44" />
          </div>
          <SkeletonEntryList bare count={10} />
        </Card>
        <SkeletonAnchor className="order-1 xl:order-none" lines={2} />
      </div>
    </PageSkeleton>
  );
}

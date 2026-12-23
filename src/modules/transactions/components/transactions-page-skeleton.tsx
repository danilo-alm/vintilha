"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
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
        <SkeletonHeader title="w-44" />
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
      <SkeletonHeader
        title="w-44"
        actions={
          <>
            <SkeletonButton className="w-36 max-sm:hidden" />
            <SkeletonButton className="w-24 sm:w-40" />
          </>
        }
      />
      <Card className="flex items-center gap-2 p-2.5">
        <Skeleton className="h-11 min-w-0 flex-1 rounded-lg pointer-fine:h-9" />
        <SkeletonButton className="w-20 max-sm:hidden" />
        <SkeletonButton className="w-11 sm:w-28" />
      </Card>
      <SkeletonAnchor className="mt-3" lines={1} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <SkeletonLine className="w-28" />
        <div className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-between">
          <SkeletonButton size="sm" className="w-24" />
          <SkeletonButton size="sm" className="w-24" />
          <SkeletonButton size="sm" className="w-28" />
        </div>
      </div>
      <div className="mt-1 mb-2 flex items-center gap-1.5 overflow-hidden">
        <SkeletonButton size="sm" className="w-24" />
        <SkeletonButton size="sm" className="w-32" />
      </div>
      <div data-skeleton-list="">
        <SkeletonEntryList count={10} />
      </div>
    </PageSkeleton>
  );
}

"use client";

import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
} from "@/components/ui/page-skeleton-client";
import { Skeleton } from "@/components/ui/skeleton";

export function TransactionsPageSkeleton() {
  const disclosure = "flex min-h-11 items-center pointer-fine:min-h-8";
  return (
    <PageSkeletonClient>
      <SkeletonHeader
        title="w-44"
        actions={
          <>
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-32" />
          </>
        }
      />
      <div className="rounded-xl border border-divider bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
        <div className="flex flex-wrap items-end gap-2 p-3">
          <Skeleton className="h-11 min-w-0 flex-1 basis-64 rounded-lg pointer-fine:h-9" />
          <SkeletonButton className="w-20" />
        </div>
        <div className={`border-t border-divider px-3 ${disclosure}`}>
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <SkeletonMetric key={item} link />
        ))}
      </div>
      <div className={`mt-2 ${disclosure}`}>
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <SkeletonLine className="w-32" />
        <div className="flex flex-wrap items-center gap-1.5">
          <SkeletonButton size="sm" className="w-24" />
          <SkeletonButton size="sm" className="w-24" />
        </div>
      </div>
      <div className="mt-1.5 mb-2 flex flex-wrap items-center gap-1.5">
        <SkeletonButton size="sm" className="w-24" />
        <SkeletonButton size="sm" className="w-32" />
        <SkeletonButton size="sm" className="w-24" />
      </div>
      <SkeletonEntryList count={10} />
    </PageSkeletonClient>
  );
}

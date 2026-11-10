"use client";

import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLink,
  SkeletonMetric,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton-client";

export function AccountsPageSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonHeader
        title="w-32"
        actions={
          <>
            <SkeletonButton size="sm" className="w-32" />
            <SkeletonButton size="sm" className="w-24" />
            <SkeletonButton className="w-28" />
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <SkeletonSegmented widths={["w-12", "w-16"]} />
        <div className="flex flex-wrap items-center gap-x-4">
          <SkeletonLink className="w-24 pointer-fine:min-h-7" />
          <SkeletonLink className="w-20 pointer-fine:min-h-7" />
        </div>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
        <SkeletonMetric className="col-span-2 md:col-span-1" />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonCollectionGrid footer />
    </PageSkeletonClient>
  );
}

"use client";

import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton-client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function CardsPageSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonHeader
        title="w-32"
        actions={<SkeletonButton className="w-28" />}
      />
      <div className="mb-3">
        <SkeletonSegmented widths={["w-12", "w-16"]} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={index} className="flex min-w-0 flex-col overflow-hidden">
            <Skeleton className="h-1 shrink-0 rounded-none" />
            <div className="flex flex-1 flex-col gap-3 p-3.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <SkeletonLine className="w-1/2" />
                  <SkeletonLine size="xs" className="mt-0.5 w-3/4" />
                </div>
                <Skeleton className="h-5 w-14 shrink-0" />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {[0, 1].map((item) => (
                  <div key={item} className="min-w-0">
                    <SkeletonLine size="xs" className="w-14" />
                    <Skeleton className="mt-1 h-4 w-24 max-w-full" />
                  </div>
                ))}
              </div>
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <SkeletonLine size="xs" className="w-20" />
                  <SkeletonLine size="xs" className="w-28" />
                </div>
                <Skeleton className="mt-1 h-1.5 w-full rounded-full" />
              </div>
              <div className="mt-auto min-w-0 border-t border-divider pt-2">
                <SkeletonLine size="xs" className="w-1/2" />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <div className="mt-6 min-w-0">
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <SkeletonLine className="min-w-0 flex-1 basis-48 w-36" />
          <div className="flex items-end gap-2">
            <div className="w-36">
              <SkeletonLine size="xs" className="mb-1.5 w-10" />
              <SkeletonButton className="w-36" />
            </div>
            <SkeletonButton className="w-20" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SkeletonMetric />
          <SkeletonMetric />
          <SkeletonMetric />
        </div>
      </div>
    </PageSkeletonClient>
  );
}

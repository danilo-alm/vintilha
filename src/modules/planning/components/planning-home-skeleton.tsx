"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeletonClient,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
} from "@/components/ui/page-skeleton-client";
import { Skeleton } from "@/components/ui/skeleton";

export function PlanningHomeSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonHeader title="w-40" />
      <div className="mb-4 flex gap-2 overflow-hidden border-b border-divider pb-2">
        {["w-14", "w-24", "w-28", "w-20", "w-28"].map((width, index) => (
          <Skeleton
            key={index}
            className={`h-9 shrink-0 rounded-md ${width}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        {[0, 1].map((panel) => (
          <Card key={panel} className="min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-4">
              <SkeletonLine className="w-36" />
              <SkeletonLine size="xs" className="w-12" />
            </div>
            <div className="divide-y divide-divider">
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-3 px-4 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <SkeletonLine className="w-2/3" />
                    {panel === 0 && (
                      <SkeletonLine size="xs" className="w-1/3" />
                    )}
                  </div>
                  <SkeletonLine className="w-20" />
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </PageSkeletonClient>
  );
}

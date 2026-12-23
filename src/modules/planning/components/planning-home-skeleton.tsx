"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonPlanningTabs,
} from "@/components/ui/page-skeleton";

export function PlanningHomeSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonPlanningTabs />
      <SkeletonHeader title="w-40" />
      <SkeletonAnchor lines={2} />
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        {[0, 1, 2].map((panel) => (
          <Card key={panel} className="min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-4">
              <SkeletonLine className="w-36" />
              <SkeletonLine size="xs" className="w-12" />
            </div>
            <div className="rows">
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
    </PageSkeleton>
  );
}

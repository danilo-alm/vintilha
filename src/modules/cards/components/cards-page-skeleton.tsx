"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonAnchor,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonPanel,
  SkeletonTile,
} from "@/components/ui/page-skeleton";

export function CardsPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-32"
        actions={
          <>
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-11 pointer-fine:w-9" />
          </>
        }
      />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26.25rem]">
        <SkeletonAnchor lines={4} />
        <div className="grid min-w-0 gap-3 sm:gap-4">
          <Card className="px-4 py-1.5 sm:px-6 sm:py-2.5">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="border-b border-divider py-3.5 last:border-0"
              >
                <div className="flex min-h-9 items-center gap-3">
                  <SkeletonTile className="size-9" />
                  <div className="min-w-0 flex-1">
                    <SkeletonLine className="w-40" />
                    <SkeletonLine size="xs" className="w-28" />
                  </div>
                </div>
                <SkeletonMeter className="mt-3" />
                <div className="mt-1.5 flex justify-between gap-3">
                  <SkeletonLine className="w-28" />
                  <SkeletonLine className="w-28" />
                </div>
              </div>
            ))}
          </Card>
          <SkeletonPanel title="w-44">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="flex min-h-13 items-center justify-between gap-3 border-b border-divider last:border-0"
              >
                <SkeletonLine className="w-32" />
                <SkeletonLine className="w-24" />
              </div>
            ))}
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

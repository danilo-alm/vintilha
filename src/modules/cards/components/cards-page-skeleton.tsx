"use client";

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonLine,
  SkeletonMeter,
  SkeletonHeader,
  SkeletonPeriodBar,
  SkeletonAnchor,
  SkeletonStats,
  SkeletonCollectionGrid,
  SkeletonSection,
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
      <SkeletonAnchor lines={0} />
      <SkeletonCollectionGrid
        count={2}
        className="mt-3 grid gap-3 md:grid-cols-2"
        badge
        primary={
          <>
            <SkeletonStats count={2} emphasis className="grid-cols-2" />
            <SkeletonMeter className="mt-3" />
            <SkeletonLine size="xs" className="mt-1.5 w-1/2" />
          </>
        }
      />
      <SkeletonSection title="w-36">
        <Card>
          <SkeletonPeriodBar />
          <SkeletonStats count={3} emphasis className="grid-cols-1 p-4" />
        </Card>
      </SkeletonSection>
    </PageSkeleton>
  );
}

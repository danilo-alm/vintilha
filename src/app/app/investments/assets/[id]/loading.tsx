import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonStats,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  const add = <SkeletonButton size="sm" className="w-24" />;
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonBadge />
            <SkeletonBadge className="w-20" />
            <SkeletonBadge className="w-16" />
            <SkeletonLine size="xs" className="w-8" />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-24" />
          </>
        }
      />
      {/* Market hero: price column beside the chart, as in `MarketPanel`. */}
      <SkeletonPanel className="mb-3">
        <div className="@container">
          <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-[minmax(14rem,18rem)_minmax(0,1fr)]">
            <div className="min-w-0">
              <SkeletonLine size="xs" className="w-40" />
              <SkeletonLine size="3xl" className="mt-1.5 w-44" />
              <SkeletonLine size="xs" className="mt-1 w-56" />
              <SkeletonButton size="sm" className="mt-7 w-48" />
            </div>
            <div className="min-w-0">
              <div className="mb-2 flex items-center justify-between gap-3">
                <SkeletonLine size="xs" className="w-48" />
                <SkeletonButton size="sm" className="w-28" />
              </div>
              <Skeleton className="h-44 w-full @2xl:h-56" />
              <SkeletonStats
                count={4}
                className="mt-2.5 grid-cols-2 gap-y-1.5 @md:grid-cols-4"
              />
            </div>
          </div>
        </div>
      </SkeletonPanel>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <SkeletonAnchor lines={4} />
          <SkeletonPanel flush actions={add}>
            <SkeletonRows count={3} />
          </SkeletonPanel>
        </div>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush actions={add}>
            <SkeletonRows count={3} />
          </SkeletonPanel>
          <Card className="py-1.5">
            <SkeletonRows count={1} value={add} />
          </Card>
          <Card className="py-1.5">
            <SkeletonRows count={3} value={add} />
          </Card>
        </div>
      </div>
      <Card className="mt-3 flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <SkeletonLine className="w-48" />
        <SkeletonLine className="w-16" />
      </Card>
    </PageSkeleton>
  );
}

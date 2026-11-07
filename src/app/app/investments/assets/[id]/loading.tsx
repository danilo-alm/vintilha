import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
  SkeletonStats,
} from "@/components/ui/page-skeleton";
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
      <SkeletonPanel className="mb-3" icon>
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
          <SkeletonPanel icon>
            <SkeletonStats
              count={6}
              className="grid-cols-2 items-start sm:grid-cols-3"
            />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={5} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
        </div>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows dense count={3} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

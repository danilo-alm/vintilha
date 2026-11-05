import {
  PageSkeleton,
  SkeletonButton,
  SkeletonChart,
  SkeletonHeader,
  SkeletonLine,
  SkeletonLink,
  SkeletonMeter,
  SkeletonMetric,
  SkeletonMonthSwitcher,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** The overview only: the route group keeps this skeleton from wrapping the other /app routes. */
export default function Loading() {
  const link = <SkeletonLink />;
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <div className="-mt-2 mb-3 flex flex-wrap items-center gap-2">
        <SkeletonMonthSwitcher />
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-2 sm:max-w-sm">
          <Skeleton className="h-11 min-w-0 flex-1 rounded-lg pointer-fine:h-9" />
          <SkeletonButton className="w-20" />
        </div>
      </div>
      <SkeletonLine size="xs" className="mb-2 w-3/4 max-w-lg" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SkeletonMetric link className="col-span-2 lg:col-span-1" />
        <SkeletonMetric detail link />
        <SkeletonMetric detail link />
        <SkeletonMetric detail link className="col-span-2 lg:col-span-1" />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <SkeletonPanel icon flush actions={link}>
          <SkeletonRows dense lead="sm" count={4} />
        </SkeletonPanel>
        <SkeletonPanel icon flush actions={link}>
          <SkeletonRows dense lead="md" count={4} />
        </SkeletonPanel>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <SkeletonPanel icon title="w-20" actions={link}>
          <SkeletonLine size="xl" className="w-10" />
          <div className="mt-1 space-y-0.5">
            <SkeletonLine size="xs" className="w-4/5" />
            <SkeletonLine size="xs" className="w-3/5" />
          </div>
        </SkeletonPanel>
        <SkeletonPanel icon title="w-20" actions={link}>
          <SkeletonLine size="xl" className="w-3/5" />
          <SkeletonLine size="xs" className="w-2/5" />
          <SkeletonMeter className="mt-2" />
          <SkeletonLine size="xs" className="mt-1 w-1/4" />
        </SkeletonPanel>
        <SkeletonPanel icon title="w-16" actions={link}>
          <div className="space-y-2.5">
            {[0, 1].map((item) => (
              <div key={item}>
                <SkeletonLine size="xs" className="w-1/2" />
                <SkeletonMeter className="mt-1" />
              </div>
            ))}
          </div>
        </SkeletonPanel>
        <SkeletonPanel icon title="w-20">
          <Skeleton className="h-14 w-full rounded-lg" />
        </SkeletonPanel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <SkeletonPanel
          icon
          actions={
            <>
              <SkeletonLine size="xs" className="w-14" />
              <SkeletonLine size="xs" className="w-14" />
            </>
          }
        >
          <SkeletonChart className="h-44" />
        </SkeletonPanel>
        <SkeletonPanel icon actions={link}>
          <SkeletonLine size="base" className="mb-1 w-36" />
          <SkeletonChart variant="area" className="h-36" />
        </SkeletonPanel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <SkeletonPanel icon flush actions={link}>
          <SkeletonRows dense meter meta={false} count={4} />
        </SkeletonPanel>
        <SkeletonPanel icon flush actions={link}>
          <SkeletonRows dense count={4} />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

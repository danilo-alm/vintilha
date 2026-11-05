import {
  PageSkeleton,
  SkeletonButton,
  SkeletonChart,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonTable,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-44"
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-28" />
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonLine size="xs" className="mt-2 w-2/3 max-w-xl" />
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <SkeletonPanel icon>
          <SkeletonChart variant="area" />
        </SkeletonPanel>
        <SkeletonPanel icon>
          <SkeletonChart />
        </SkeletonPanel>
      </div>
      <SkeletonPanel
        flush
        className="mt-3"
        actions={<SkeletonButton size="sm" className="w-32" />}
      >
        <SkeletonTable columns={6} subline minWidth="min-w-[46rem]" />
      </SkeletonPanel>
    </PageSkeleton>
  );
}

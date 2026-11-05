import {
  PageSkeleton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-32" />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <SkeletonPanel icon>
          <SkeletonLine size="2xl" className="w-16" />
          <SkeletonMeter className="mt-1.5" />
          <SkeletonLine size="xs" className="mt-1.5 w-1/2" />
        </SkeletonPanel>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SkeletonMetric />
          <SkeletonMetric />
          <SkeletonMetric className="max-sm:col-span-2" />
        </div>
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <SkeletonPanel key={item} icon flush>
            <SkeletonRows dense count={3} />
          </SkeletonPanel>
        ))}
      </div>
    </PageSkeleton>
  );
}

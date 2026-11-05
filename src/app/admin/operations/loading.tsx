import {
  PageSkeleton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonPanel,
  SkeletonRows,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-32" />
      <SkeletonLine size="base" className="mb-3 w-3/4" />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <SkeletonPanel icon>
          <SkeletonStats count={5} className="grid-cols-2 lg:grid-cols-1" />
        </SkeletonPanel>
        <SkeletonPanel icon flush>
          <div className="px-4 py-3">
            <SkeletonLine className="mb-1.5 w-1/3" />
            <SkeletonMeter />
          </div>
          <SkeletonRows dense count={6} />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

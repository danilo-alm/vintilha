import {
  PageSkeleton,
  SkeletonButton,
  SkeletonPanel,
  SkeletonRows,
  SkeletonStats,
  SkeletonHeader,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-56"
        actions={<SkeletonButton className="w-32" />}
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-3">
          <SkeletonPanel icon>
            <SkeletonStats count={6} className="grid-cols-2 sm:grid-cols-3" />
          </SkeletonPanel>
          <SkeletonPanel icon flush>
            <SkeletonRows dense count={5} />
          </SkeletonPanel>
        </div>
        <div className="grid min-w-0 gap-3">
          <SkeletonPanel icon flush>
            <SkeletonRows dense count={3} />
          </SkeletonPanel>
          <SkeletonPanel icon flush>
            <SkeletonRows dense count={1} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

import {
  PageSkeleton,
  SkeletonLine,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonMetric,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonBadge className="w-20" />
            <SkeletonLine size="xs" className="w-40" />
          </>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
        <SkeletonMetric className="col-span-2 md:col-span-1" />
      </div>
      <SkeletonRows
        count={8}
        className="overflow-hidden rounded-xl border border-outline bg-card"
      />
    </PageSkeleton>
  );
}

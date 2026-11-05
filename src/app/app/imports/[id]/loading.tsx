import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonIdentityMeta,
  SkeletonLine,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        title="w-64"
        meta={
          <>
            <SkeletonIdentityMeta className="w-32" />
            <SkeletonBadge className="w-10" />
            <SkeletonLine size="xs" className="w-28" />
          </>
        }
        actions={<SkeletonButton size="sm" className="w-36" />}
      />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonLine size="xs" className="mb-3 w-2/3 max-w-xl" />
      <SkeletonPanel flush icon>
        <SkeletonRows count={8} />
      </SkeletonPanel>
    </PageSkeleton>
  );
}

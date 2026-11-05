import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonField,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonMetric,
  SkeletonSection,
  SkeletonSegmented,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-32"
        actions={<SkeletonButton className="w-28" />}
      />
      <SkeletonSegmented className="mb-3" widths={["w-12", "w-16"]} />
      <SkeletonCollectionGrid
        count={2}
        badge
        footer
        primary={
          <>
            <SkeletonStats count={2} emphasis className="grid-cols-2" />
            <div className="mt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <SkeletonLine size="xs" className="w-20" />
                <SkeletonLine size="xs" className="w-28" />
              </div>
              <SkeletonMeter className="mt-1" />
            </div>
          </>
        }
      />
      <SkeletonSection
        actions={
          <div className="flex items-end gap-2">
            <SkeletonField label="w-10" className="w-36" />
            <SkeletonButton className="w-20" />
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <SkeletonMetric />
          <SkeletonMetric />
          <SkeletonMetric />
        </div>
      </SkeletonSection>
    </PageSkeleton>
  );
}

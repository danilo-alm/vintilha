import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonMeter,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonCollectionGrid,
  SkeletonPlanningTabs,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonPlanningTabs />
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-28" />}
      />
      <SkeletonAnchor lines={2} />
      <SkeletonCollectionGrid
        className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        primary={
          <>
            <SkeletonLine size="xl" className="w-40" />
            <SkeletonMeter className="mt-2" />
            <SkeletonButton size="sm" className="mt-3 w-24" />
          </>
        }
      />
    </PageSkeleton>
  );
}

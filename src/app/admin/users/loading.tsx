import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonSegmented,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-28" />}
      />
      <SkeletonSegmented
        className="mb-3"
        widths={["w-12", "w-12", "w-16", "w-24"]}
      />
      <SkeletonCollectionGrid
        count={6}
        footer
        primary={<SkeletonStats count={2} className="grid-cols-2" />}
      />
    </PageSkeleton>
  );
}

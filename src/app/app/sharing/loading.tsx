import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonStats,
  SkeletonCollectionGrid,
  SkeletonSection,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonAnchor figures={2} lines={1} />
      <SkeletonSection>
        <SkeletonCollectionGrid
          className="grid gap-3 lg:grid-cols-2"
          badge
          primary={<SkeletonStats count={2} className="grid-cols-2" />}
        />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonCollectionGrid
          className="grid gap-3 lg:grid-cols-2"
          badge
          footer
          primary={<SkeletonStats count={3} className="grid-cols-3" />}
        />
      </SkeletonSection>
    </PageSkeleton>
  );
}

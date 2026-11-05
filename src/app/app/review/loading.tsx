import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
  SkeletonSection,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  const primary = (
    <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
      <SkeletonLine size="base" className="w-28" />
      <SkeletonButton size="sm" className="w-24" />
    </div>
  );
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-44" />
      <SkeletonSegmented
        className="mb-1"
        widths={["w-10", "w-20", "w-20", "w-16"]}
      />
      {[0, 1].map((item) => (
        <SkeletonSection key={item} className="mt-5">
          <SkeletonCollectionGrid count={2} primary={primary} />
        </SkeletonSection>
      ))}
    </PageSkeleton>
  );
}

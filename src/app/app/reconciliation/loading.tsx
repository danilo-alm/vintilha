import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-36" />}
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <SkeletonSegmented widths={["w-10", "w-14", "w-16"]} />
      </div>
      <SkeletonCollectionGrid
        badge
        footer
        primary={
          <>
            <SkeletonLine size="xs" className="w-16" />
            <SkeletonLine size="xl" className="mt-0.5 w-2/5 min-w-32" />
          </>
        }
      />
    </PageSkeleton>
  );
}

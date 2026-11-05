import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
  SkeletonLink,
  SkeletonPanel,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <SkeletonCollectionGrid
          badge
          primary={
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="min-w-0">
                  <SkeletonLine size="base" className="w-8" />
                  <SkeletonLine size="xs" className="w-4/5" />
                </div>
              ))}
            </div>
          }
        />
        <SkeletonPanel icon>
          <SkeletonLine className="w-full" />
          <SkeletonLine className="w-full" />
          <SkeletonLine className="w-2/3" />
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <SkeletonButton className="w-28" />
            <SkeletonLink className="w-24" />
          </div>
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

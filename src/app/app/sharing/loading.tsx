import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonSection,
  SkeletonStats,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <Skeleton className="mb-3 h-14 w-full rounded-lg sm:h-9" />
      <div className="grid items-start gap-3 md:grid-cols-2">
        {[0, 1].map((item) => (
          <SkeletonPanel key={item} icon>
            {[0, 1].map((row) => (
              <div
                key={row}
                className="flex min-h-11 items-center justify-between gap-3 pointer-fine:min-h-8"
              >
                <SkeletonLine className="w-1/3" />
                <SkeletonLine className="w-16 shrink-0" />
              </div>
            ))}
          </SkeletonPanel>
        ))}
      </div>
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

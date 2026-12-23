import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonBadge,
  SkeletonTile,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonSection,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function CardDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonTile className="size-9" />
            <SkeletonLine className="w-32" />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-24" />
          </>
        }
      />
      <SkeletonAnchor figures={2} lines={0} />
      <SkeletonSection
        title="w-20"
        actions={<SkeletonButton size="sm" className="w-32" />}
      >
        {/* The open statement alone, then the paid ones in one line each. */}
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <SkeletonLine className="w-36" />
            <SkeletonBadge />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <SkeletonLine size="xl" className="w-56" />
            <SkeletonButton className="w-40" />
          </div>
          <div className="mt-2 border-t border-divider pt-1.5">
            <div className="flex min-h-11 items-center pointer-fine:min-h-8">
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </Card>
        <Card className="rows mt-3">
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex min-h-11 items-center justify-between gap-3 px-4"
            >
              <SkeletonLine className="w-32" />
              <SkeletonLine className="w-28" />
            </div>
          ))}
        </Card>
      </SkeletonSection>
    </PageSkeleton>
  );
}

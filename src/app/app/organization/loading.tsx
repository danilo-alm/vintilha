import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonTile,
  SkeletonHeader,
  SkeletonAreaNav,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonAreaNav widths={["w-20", "w-12", "w-14"]} />
      <SkeletonHeader
        title="w-44"
        actions={<SkeletonButton className="w-36" />}
      />
      <div className="min-w-0">
        <div>
          <Skeleton className="h-11 w-full rounded-lg pointer-fine:h-9 sm:max-w-72" />
        </div>
        <div className="mt-3">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
              <Card key={item} className="flex min-h-20 items-center gap-3 p-3">
                <SkeletonTile size="lg" />
                <div className="min-w-0 flex-1">
                  <SkeletonLine className="w-1/2" />
                  <SkeletonLine size="xs" className="mt-0.5 w-1/3" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}

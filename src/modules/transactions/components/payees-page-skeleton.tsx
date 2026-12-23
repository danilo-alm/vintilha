import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonTile,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function PayeesPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader back title="w-40" />
      <Skeleton className="h-11 w-full rounded-lg sm:max-w-sm pointer-fine:h-9" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 9 }, (_, index) => (
          <Card key={index} className="flex gap-2.5 p-4">
            <SkeletonTile />
            <div className="min-w-0 flex-1">
              <SkeletonLine className="w-1/2" />
              <SkeletonLine size="xs" className="mt-0.5 w-2/3" />
              <SkeletonLine size="xs" className="mt-3 w-12" />
              <SkeletonLine size="xl" className="mt-0.5 w-28" />
            </div>
          </Card>
        ))}
      </div>
    </PageSkeleton>
  );
}

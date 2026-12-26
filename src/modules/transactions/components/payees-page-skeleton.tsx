import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonAreaHead,
  SkeletonLine,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function PayeesPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonAreaHead title="w-44" widths={["w-24", "w-22"]} />
      <Skeleton className="h-11 w-full rounded-lg sm:max-w-82.5" />
      <Card className="mt-3 px-4 py-4.5 sm:mt-4 sm:px-6 sm:py-5.5">
        <SkeletonLine size="base" className="w-36" />
        <SkeletonLine className="mb-2 w-64" />
        {Array.from({ length: 9 }, (_, index) => (
          <div key={index} className="border-t border-divider py-2.5">
            <div className="flex justify-between gap-4">
              <SkeletonLine className="w-2/5" />
              <SkeletonLine className="w-24" />
            </div>
            <Skeleton className="mt-2 h-1.5 w-full" />
          </div>
        ))}
      </Card>
    </PageSkeleton>
  );
}

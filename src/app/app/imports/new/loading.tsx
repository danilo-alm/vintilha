import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonField,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back title="w-40" />
      <div className="mb-3 flex min-w-0 items-center gap-1.5 overflow-hidden">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="flex min-h-11 shrink-0 items-center gap-1.5 pointer-fine:min-h-7"
          >
            {item > 0 && <span className="h-px w-3 bg-divider sm:w-5" />}
            <Skeleton className="size-6 rounded-full" />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
      <Card className="min-w-0 p-3.5 sm:p-4">
        <div className="flex flex-col gap-4">
          <div className="min-w-0">
            <SkeletonLine className="mb-1.5 w-24" />
            <div className="grid gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <Skeleton key={item} className="h-14 rounded-lg" />
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SkeletonField />
            <SkeletonField />
          </div>
          <div className="flex justify-end">
            <SkeletonButton className="w-24" />
          </div>
        </div>
      </Card>
    </PageSkeleton>
  );
}

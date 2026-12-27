import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonPanel,
  SkeletonField,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <Skeleton className="mb-3 h-14 w-full rounded-lg sm:h-9" />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <SkeletonPanel flush>
          <div className="rows">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
              <div key={item} className="px-4 py-0.5 pointer-fine:py-1">
                <div className="flex min-h-11 items-center gap-2.5 pointer-fine:min-h-8">
                  <Skeleton className="size-4 shrink-0" />
                  <SkeletonLine className="w-2/5" />
                </div>
                {item === 0 && (
                  <div className="flex items-center justify-between gap-3 ps-6.5 pb-2">
                    <SkeletonLine className="w-2/5" />
                    <Skeleton className="h-11 w-18 shrink-0 rounded-lg pointer-fine:h-9" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </SkeletonPanel>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel>
            <div className="grid gap-3 sm:grid-cols-2">
              <SkeletonField />
              <SkeletonField />
            </div>
          </SkeletonPanel>
          <Skeleton className="h-11 w-full rounded-xl pointer-fine:h-9" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        <SkeletonButton className="w-24" />
      </div>
    </PageSkeleton>
  );
}

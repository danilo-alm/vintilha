import {
  PageSkeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonTwoTabs,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <SkeletonTwoTabs />
      <Skeleton className="mb-3 h-14 w-full rounded-lg sm:h-9" />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <SkeletonPanel flush>
          <div className="divide-y divide-divider">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2"
              >
                <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                  <Skeleton className="size-4 shrink-0" />
                  <SkeletonLine className="w-3/5" />
                </div>
                <Skeleton className="h-11 w-36 shrink-0 rounded-lg pointer-fine:h-9" />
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
          <SkeletonPanel>
            <div className="grid gap-3 sm:grid-cols-2">
              <SkeletonField />
              <SkeletonField />
              <SkeletonField />
              <SkeletonField />
            </div>
          </SkeletonPanel>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        <SkeletonButton className="w-24" />
      </div>
    </PageSkeleton>
  );
}

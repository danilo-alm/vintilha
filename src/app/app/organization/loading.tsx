import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonTile,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-44"
        actions={<SkeletonButton className="w-36" />}
      />
      <div className="min-w-0 rounded-2xl border border-divider bg-card">
        <div className="flex flex-col gap-4 border-b border-divider p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex gap-1 rounded-xl bg-subtle p-1">
            {["w-16", "w-10", "w-12"].map((width) => (
              <div
                key={width}
                className="flex min-h-11 flex-1 items-center justify-center px-3 pointer-fine:min-h-9"
              >
                <Skeleton className={`h-3 ${width}`} />
              </div>
            ))}
          </div>
          <Skeleton className="h-11 w-full rounded-lg sm:max-w-72 pointer-fine:h-9" />
        </div>
        <div className="p-4 sm:p-5">
          <SkeletonLine className="mb-4 w-2/3 max-w-xl" />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
              <div
                key={item}
                className="flex min-h-20 items-center gap-3 rounded-xl border border-divider p-3"
              >
                <SkeletonTile size="lg" />
                <div className="min-w-0 flex-1">
                  <SkeletonLine className="w-1/2" />
                  <SkeletonLine size="xs" className="mt-0.5 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonTile,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <SkeletonTile size="lg" />
            <div className="min-w-0 flex-1">
              <SkeletonLine className="w-40" />
              <SkeletonLine className="mt-1 w-full max-w-prose" />
              <SkeletonLine className="w-2/3" />
            </div>
          </div>
          <div className="mt-4 grid gap-4 border-t border-divider pt-4 sm:grid-cols-3 sm:gap-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="min-w-0">
                <Skeleton className="size-4" />
                <SkeletonLine className="mt-1.5 w-2/3" />
                <SkeletonLine size="xs" className="w-full" />
                <SkeletonLine size="xs" className="w-4/5" />
              </div>
            ))}
          </div>
          <SkeletonLine size="xs" className="mt-4 w-3/4" />
          <Skeleton className="mt-4 h-14 w-full rounded-lg" />
          <SkeletonButton className="mt-4 w-40" />
        </Card>
        <SkeletonPanel title="w-40">
          <div className="flex flex-col gap-1">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="flex min-h-11 items-center gap-2 pointer-fine:min-h-8"
              >
                <Skeleton className="size-4 shrink-0" />
                <SkeletonLine className="w-1/2" />
              </div>
            ))}
          </div>
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

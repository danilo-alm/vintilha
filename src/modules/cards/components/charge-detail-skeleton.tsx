import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function ChargeDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        actions={
          <>
            <SkeletonButton className="w-40 max-sm:hidden" />
            <SkeletonButton className="w-24 max-sm:hidden" />
            <SkeletonButton className="w-24 max-sm:hidden" />
          </>
        }
      />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26.25rem]">
        <Card className="px-4 py-4.5 sm:px-6 sm:py-5.5">
          <SkeletonLine className="w-56 max-w-full" />
          <Skeleton className="mt-2 h-10 w-40" />
          <SkeletonLine className="mt-2 w-64 max-w-full" />
          <div className="mt-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="flex min-h-12 items-center gap-8 border-b border-divider last:border-0"
              >
                <SkeletonLine className="w-16" />
                <SkeletonLine className="w-36" />
              </div>
            ))}
          </div>
        </Card>
        <SkeletonPanel title="w-24">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <SkeletonLine className="w-32" />
            <SkeletonLine className="w-20" />
          </div>
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

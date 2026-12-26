import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonPanel,
  SkeletonRows,
  SkeletonTile,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function CardDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonTile className="size-5" />
            <SkeletonLine className="w-40" />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-32 max-sm:hidden" />
            <SkeletonButton className="w-24 max-sm:hidden" />
            <SkeletonButton className="w-40 max-sm:hidden" />
          </>
        }
      />
      <div className="grid gap-3 sm:gap-4">
        <Card className="night grid gap-x-8 gap-y-3 px-4 py-4.5 sm:px-6 sm:py-5.5 lg:grid-cols-[minmax(0,1fr)_25rem]">
          <div>
            <SkeletonLine className="w-32" />
            <Skeleton className="mt-2 h-10 w-44" />
            <SkeletonLine className="mt-2 w-56 max-w-full" />
          </div>
          <div className="self-end max-lg:row-start-3">
            <SkeletonMeter />
            <SkeletonLine className="mt-2 w-40" />
          </div>
          <Skeleton className="h-31 w-full lg:col-span-2 lg:h-44" />
        </Card>
        <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23.75rem]">
          <SkeletonPanel title="w-40">
            <SkeletonEntryList bare />
          </SkeletonPanel>
          <SkeletonPanel title="w-36" className="max-lg:hidden">
            <SkeletonRows count={3} meter className="-mx-4" />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function EntryDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        title="w-64"
        actions={
          <>
            <SkeletonButton className="w-24 max-sm:hidden" />
            <SkeletonButton className="w-11 sm:w-28" />
          </>
        }
      />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:grid-rows-[auto_1fr]">
        <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:pt-5.5 sm:pb-3.5">
          <SkeletonLine size="base" className="w-64" />
          <Skeleton className="mt-2 h-9 w-48" />
          <SkeletonLine className="mt-2.5 w-52" />
          <div className="mt-3.5">
            {["w-40", "w-28", "w-36", "w-32"].map((width) => (
              <div
                key={width}
                className="flex min-h-12 items-center gap-3 border-b border-divider last:border-b-0"
              >
                <div className="w-26 shrink-0 sm:w-33.5">
                  <SkeletonLine className="w-16" />
                </div>
                <SkeletonLine className={width} />
              </div>
            ))}
          </div>
        </Card>
        <SkeletonPanel className="max-lg:order-last lg:row-span-2">
          <Skeleton className="h-20 w-full rounded-lg sm:h-34" />
        </SkeletonPanel>
        <SkeletonEntryList count={3} />
      </div>
    </PageSkeleton>
  );
}

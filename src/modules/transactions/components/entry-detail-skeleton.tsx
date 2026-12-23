import { cn } from "@/lib/utils";
import { Card, inset } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonStats,
  SkeletonPanel,
  SkeletonSection,
  SkeletonEntryList,
  SkeletonLink,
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
            <SkeletonButton className="w-20" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        <Card className="min-w-0 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <SkeletonBadge />
            <SkeletonBadge className="w-16" />
            <SkeletonLine size="xs" className="w-20" />
          </div>
          <SkeletonLine size="2xl" className="mt-2 w-44" />
          <SkeletonLine className="w-1/3" />
          <div className={cn(inset, "mt-3")}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Skeleton className="size-8 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <SkeletonLine className="w-1/2" />
                  <SkeletonLine size="xs" className="w-1/3" />
                </div>
              </div>
              <SkeletonLine className="w-20 shrink-0" />
            </div>
          </div>
          <SkeletonStats count={2} className="mt-3 sm:grid-cols-2" />
        </Card>
        <SkeletonPanel className="lg:row-span-2">
          <Skeleton className="mb-2.5 h-20 w-full rounded-lg" />
          <SkeletonLine className="w-1/2" />
          <SkeletonLine size="xs" className="w-1/4" />
        </SkeletonPanel>
        <SkeletonSection
          title="w-64 max-w-full"
          className="max-lg:mt-2 lg:mt-1"
          actions={<SkeletonLink className="w-16 pointer-fine:min-h-8" />}
        >
          <SkeletonEntryList count={3} />
        </SkeletonSection>
      </div>
    </PageSkeleton>
  );
}

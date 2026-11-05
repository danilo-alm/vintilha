import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonLink,
  SkeletonPanel,
  SkeletonTile,
  SkeletonTwoTabs,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonTwoTabs />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {[0, 1, 2].map((item) => (
            <Card key={item} className="h-full p-3.5">
              <div className="flex items-start gap-2.5">
                <SkeletonTile />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-x-1.5">
                    <SkeletonLine className="w-1/2" />
                    <SkeletonBadge />
                  </div>
                  <SkeletonLine size="xs" className="w-2/5" />
                </div>
              </div>
              <SkeletonLine size="xs" className="mt-2 w-3/5" />
              <SkeletonLine size="xs" className="mt-0.5 w-4/5" />
            </Card>
          ))}
        </div>
        <SkeletonPanel icon>
          <SkeletonLine className="w-full" />
          <SkeletonLine className="w-2/3" />
          <SkeletonLine className="mt-3 w-1/3" />
          <SkeletonLine size="xs" className="w-4/5" />
          <Skeleton className="mt-1.5 h-20 w-full rounded-lg" />
          <SkeletonLink className="mt-1 w-24" />
          <SkeletonLine className="mt-3 w-1/3" />
          <SkeletonLine size="xs" className="w-4/5" />
          <Skeleton className="mt-1.5 h-20 w-full rounded-lg" />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

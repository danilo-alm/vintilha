import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back actions={<SkeletonButton className="w-32" />} />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <div className="grid min-w-0 gap-3 sm:gap-4">
          <Card className="px-4 py-4.5 sm:px-6 sm:py-5.5">
            <SkeletonLine className="w-20" />
            <Skeleton className="mt-2 h-10 w-36" />
            <Skeleton className="mt-6 h-48 w-full" />
          </Card>
          <SkeletonPanel>
            <SkeletonRows count={1} />
          </SkeletonPanel>
        </div>
        <SkeletonPanel>
          <SkeletonRows dense count={6} />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

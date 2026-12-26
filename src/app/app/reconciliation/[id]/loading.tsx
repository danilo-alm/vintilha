import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonBadge,
  SkeletonIdentityMeta,
  SkeletonHeader,
  SkeletonStats,
  SkeletonSection,
  SkeletonEntryList,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonIdentityMeta className="w-40" />
            <SkeletonBadge />
          </>
        }
        actions={<SkeletonButton className="w-24" />}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Card className="p-4">
            <SkeletonLine size="xs" className="w-20" />
            <SkeletonLine size="3xl" className="mt-1 w-44" />
            <SkeletonStats
              count={2}
              className="mt-4 grid-cols-2 border-t border-divider pt-3"
            />
          </Card>
          <Card className="p-4">
            <SkeletonLine className="w-36" />
            <div className="mt-3 space-y-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="flex min-w-0 items-start gap-2">
                  <Skeleton className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <SkeletonLine className="w-2/3" />
                    <SkeletonLine size="xs" className="w-4/5" />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 action-row flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
              <SkeletonButton className="w-28" />
            </div>
          </Card>
        </div>
        <SkeletonSection className="mt-2 xl:mt-0">
          <SkeletonEntryList />
        </SkeletonSection>
      </div>
    </PageSkeleton>
  );
}

import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonIdentityMeta,
  SkeletonLine,
  SkeletonMeter,
  SkeletonSection,
  SkeletonStats,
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
        actions={
          <>
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-24" />
          </>
        }
      />
      <Card className="mb-3 p-3.5">
        <SkeletonLine className="w-32" />
        <SkeletonMeter className="mt-2" />
        <SkeletonStats count={3} className="mt-3 grid-cols-3" />
      </Card>
      <SkeletonSection
        title="w-20"
        actions={<SkeletonButton size="sm" className="w-32" />}
      >
        <div className="grid items-start gap-3 xl:grid-cols-2">
          {[0, 1].map((item) => (
            <Card key={item} className="p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SkeletonLine className="w-28" />
                <SkeletonBadge />
              </div>
              <SkeletonLine size="xs" className="mt-0.5 w-3/4" />
              <SkeletonStats count={3} className="mt-2.5 grid-cols-3" />
              <div className="mt-1.5 border-t border-divider pt-1.5">
                <div className="flex min-h-11 items-center pointer-fine:min-h-8">
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <SkeletonButton size="sm" className="w-24" />
              </div>
            </Card>
          ))}
        </div>
      </SkeletonSection>
    </PageSkeleton>
  );
}

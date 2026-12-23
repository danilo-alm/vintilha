import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export function ChargeDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonBadge />
            <SkeletonBadge className="w-20" />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Card className="p-3.5">
          <SkeletonLine size="xs" className="w-16" />
          <SkeletonLine size="2xl" className="mt-0.5 w-40" />
          <SkeletonStats count={2} className="mt-3 grid-cols-2" />
        </Card>
        <Card className="p-3.5">
          <SkeletonLine className="w-28" />
          <div className="mt-1 divide-y divide-divider">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="flex min-h-11 items-center justify-between gap-x-3 py-1 pointer-fine:min-h-8"
              >
                <div className="flex min-w-0 flex-1 items-center gap-x-2">
                  <SkeletonLine className="w-28" />
                  <SkeletonBadge />
                </div>
                <SkeletonLine className="w-16 shrink-0" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageSkeleton>
  );
}

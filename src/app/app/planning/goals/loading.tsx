import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonPlanningTabs,
  SkeletonStats,
  SkeletonTile,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-28" />}
      />
      <SkeletonPlanningTabs />
      <div className="grid gap-3 xl:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Card key={item} className="h-full p-3.5">
            <div className="flex items-start gap-2.5">
              <SkeletonTile />
              <div className="min-w-0 flex-1">
                <SkeletonLine className="w-1/3" />
                <SkeletonLine size="xs" className="w-1/2" />
              </div>
              <SkeletonBadge className="w-16" />
            </div>
            <SkeletonMeter className="mt-2.5" />
            <SkeletonStats count={3} className="mt-3 grid-cols-3" />
            <SkeletonLine size="xs" className="mt-2.5 w-2/3" />
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-divider pt-3">
              <SkeletonButton size="sm" className="w-20" />
              <SkeletonButton size="sm" className="w-20" />
            </div>
          </Card>
        ))}
      </div>
    </PageSkeleton>
  );
}

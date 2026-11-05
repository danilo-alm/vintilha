import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonMonthSwitcher,
  SkeletonPlanningTabs,
  SkeletonSegmented,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonPlanningTabs />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SkeletonSegmented widths={["w-14", "w-16"]} />
        <SkeletonMonthSwitcher />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Card key={item} className="p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <SkeletonLine className="w-1/3" />
                <SkeletonLine size="xs" className="w-1/2" />
              </div>
              <SkeletonBadge className="w-10" />
            </div>
            <SkeletonMeter className="mt-2.5" />
            <SkeletonStats count={6} className="mt-3 grid-cols-3" />
            <SkeletonLine size="xs" className="mt-2.5 w-2/3" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <SkeletonButton size="sm" className="w-20" />
              <SkeletonButton size="sm" className="w-24" />
            </div>
          </Card>
        ))}
      </div>
    </PageSkeleton>
  );
}

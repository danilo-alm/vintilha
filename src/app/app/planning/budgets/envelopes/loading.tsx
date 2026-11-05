import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMeter,
  SkeletonMonthSwitcher,
  SkeletonPlanningTabs,
  SkeletonSegmented,
  SkeletonStats,
  SkeletonTile,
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
      <Card className="mb-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
            <SkeletonTile size="lg" />
            <div className="min-w-0 flex-1">
              <SkeletonLine className="w-24" />
              <SkeletonLine size="2xl" className="w-36" />
              <SkeletonLine size="xs" className="mt-0.5 w-3/5" />
            </div>
          </div>
          <SkeletonStats
            count={3}
            className="min-w-0 flex-1 basis-72 grid-cols-3"
          />
        </div>
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Card key={item} className="flex h-full flex-col gap-2.5 p-3.5">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <SkeletonLine className="w-1/3" />
                <SkeletonLine size="xs" className="w-1/2" />
              </div>
              <SkeletonButton size="sm" className="w-20" />
            </div>
            <div>
              <SkeletonLine size="xs" className="w-16" />
              <SkeletonLine size="base" className="w-28" />
            </div>
            <SkeletonMeter />
            <SkeletonStats count={3} className="grid-cols-3" />
          </Card>
        ))}
      </div>
    </PageSkeleton>
  );
}

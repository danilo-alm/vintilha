import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonMeter,
  SkeletonHeader,
  SkeletonSegmented,
  SkeletonSection,
  SkeletonAnchor,
  SkeletonStats,
  SkeletonPlanningTabs,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonPlanningTabs />
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonAnchor period lines={3} />
      <SkeletonSection
        className="mt-5"
        title="w-28"
        actions={<SkeletonSegmented widths={["w-11", "w-16"]} />}
      >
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
      </SkeletonSection>
    </PageSkeleton>
  );
}

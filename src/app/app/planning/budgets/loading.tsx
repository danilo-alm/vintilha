import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonLink,
  SkeletonButton,
  SkeletonMeter,
  SkeletonHeader,
  SkeletonSegmented,
  SkeletonSection,
  SkeletonAnchor,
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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((item) => (
            <Card key={item} className="p-3.5">
              <div className="flex items-center justify-between gap-3">
                <SkeletonLine className="w-1/3" />
                <SkeletonLine size="base" className="w-24" />
              </div>
              <SkeletonLine size="xl" className="mt-1.5 w-2/3" />
              <SkeletonMeter className="mt-2.5" />
              <SkeletonLine size="xs" className="mt-2 w-1/2" />
              <SkeletonLink className="mt-2 w-16 pointer-fine:min-h-8" />
            </Card>
          ))}
        </div>
      </SkeletonSection>
    </PageSkeleton>
  );
}

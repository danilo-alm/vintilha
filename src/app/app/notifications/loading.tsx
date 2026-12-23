import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonTile,
  SkeletonHeader,
  SkeletonSegmented,
  SkeletonSection,
  SkeletonTwoTabs,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonTwoTabs />
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton size="sm" className="w-32" />}
      />
      <SkeletonSection
        title="w-20"
        className="mt-0"
        actions={<SkeletonSegmented widths={["w-10", "w-16"]} />}
      >
        <div className="grid gap-2 lg:grid-cols-2">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Card
              key={item}
              className="flex h-full min-w-0 items-start gap-2.5 p-3"
            >
              <SkeletonTile />
              <div className="min-w-0 flex-1">
                <SkeletonLine className="w-1/2" />
                <SkeletonLine size="xs" className="mt-0.5 w-4/5" />
                <SkeletonLine size="xs" className="mt-1 w-1/4" />
              </div>
            </Card>
          ))}
        </div>
      </SkeletonSection>
    </PageSkeleton>
  );
}

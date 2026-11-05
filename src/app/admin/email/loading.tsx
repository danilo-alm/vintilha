import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonSection,
  SkeletonStats,
  SkeletonTable,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-24"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonLine size="base" className="mb-3 w-3/4" />
      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <SkeletonPanel icon>
          <SkeletonStats count={3} className="grid-cols-2" />
        </SkeletonPanel>
        <SkeletonPanel>
          <SkeletonStats
            count={6}
            emphasis
            className="grid-cols-2 sm:grid-cols-3"
          />
        </SkeletonPanel>
      </div>
      <SkeletonSection className="mt-5">
        <Card className="overflow-hidden">
          <SkeletonTable columns={5} rows={6} />
        </Card>
      </SkeletonSection>
    </PageSkeleton>
  );
}

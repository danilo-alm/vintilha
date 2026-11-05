import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back meta={<SkeletonBadge />} />
      <Card className="mb-3 p-4">
        <SkeletonStats count={3} className="grid-cols-2 sm:grid-cols-3" />
      </Card>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <SkeletonPanel flush icon>
          <SkeletonRows count={3} meta={false} />
        </SkeletonPanel>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel icon>
            <SkeletonLine className="w-1/2" />
          </SkeletonPanel>
          <SkeletonPanel flush icon>
            <SkeletonRows count={2} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

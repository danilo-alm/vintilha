import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonSection,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

function ServiceSkeleton() {
  return (
    <Card className="space-y-2.5 p-3.5">
      <SkeletonLine className="w-1/2" />
      <SkeletonLine size="xs" className="w-1/3" />
      <SkeletonLine className="w-full" />
      <SkeletonLine size="xs" className="w-2/3" />
    </Card>
  );
}
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-36"
        actions={<SkeletonButton className="w-32" />}
      />
      <Card className="p-3.5">
        <SkeletonStats
          count={4}
          emphasis
          className="grid-cols-2 sm:grid-cols-4"
        />
      </Card>
      <SkeletonSection className="mt-5">
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <ServiceSkeleton key={item} />
          ))}
        </div>
      </SkeletonSection>
      <SkeletonSection className="mt-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <ServiceSkeleton key={item} />
          ))}
        </div>
      </SkeletonSection>
    </PageSkeleton>
  );
}

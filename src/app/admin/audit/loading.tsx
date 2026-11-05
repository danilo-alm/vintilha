import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonRows,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-32"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonSegmented
        className="mb-3"
        widths={["w-12", "w-16", "w-20", "w-16"]}
      />
      <Card className="mb-3 grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <SkeletonField key={item} />
        ))}
      </Card>
      <Card className="overflow-hidden">
        <SkeletonRows dense count={8} />
      </Card>
    </PageSkeleton>
  );
}

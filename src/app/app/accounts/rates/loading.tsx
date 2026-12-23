import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back actions={<SkeletonButton className="w-32" />} />
      <div className="grid items-start gap-3 md:grid-cols-2">
        {[0].map((item) => (
          <SkeletonPanel
            key={item}
            flush
            title="w-40"
            actions={<SkeletonButton size="sm" className="w-20" />}
          >
            <div className="px-4 pb-1.5">
              <SkeletonLine size="xs" className="w-1/3" />
            </div>
            <SkeletonRows
              dense
              count={6}
              value={<Skeleton className="size-8 shrink-0 rounded-lg" />}
            />
          </SkeletonPanel>
        ))}
      </div>
    </PageSkeleton>
  );
}

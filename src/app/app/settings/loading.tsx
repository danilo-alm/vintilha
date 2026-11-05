import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
  SkeletonTwoTabs,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <SkeletonTwoTabs />
      <div className="grid gap-3 lg:grid-cols-2">
        <SkeletonPanel icon>
          <div className="space-y-3">
            <SkeletonField />
            <SkeletonField />
            <SkeletonLine size="xs" className="w-3/4" />
            <SkeletonButton className="w-24" />
          </div>
        </SkeletonPanel>
        <div className="grid content-start gap-3">
          <SkeletonPanel icon flush>
            <div className="divide-y divide-divider">
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
                >
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="flex items-center gap-1.5">
                      <SkeletonLine className="w-28" />
                      {item === 1 && <SkeletonBadge />}
                    </div>
                    <SkeletonLine size="xs" className="w-3/4" />
                  </div>
                  <SkeletonButton size="sm" className="w-24" />
                </div>
              ))}
            </div>
          </SkeletonPanel>
          <SkeletonPanel icon flush>
            <div className="grid gap-3 px-4 pt-3 pb-4 sm:grid-cols-2">
              <SkeletonField />
              <SkeletonField />
            </div>
          </SkeletonPanel>
        </div>
        <SkeletonPanel icon flush>
          <SkeletonRows lead="sm" count={4} value={false} />
        </SkeletonPanel>
        <SkeletonPanel icon>
          <SkeletonLine className="mb-2 w-4/5" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}

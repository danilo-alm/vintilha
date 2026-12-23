import { PageSkeleton, SkeletonLine } from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** Conversation height, title, the empty state at the center and the composer at the bottom. */
export default function Loading() {
  return (
    <PageSkeleton>
      <div className="flex h-[calc(100dvh-5.5rem-var(--bottom-bar))] flex-col">
        <div className="mb-3 shrink-0">
          <SkeletonLine size="2xl" className="w-40" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 py-10 text-center">
          <Skeleton className="mb-4 size-12 rounded-xl" />
          <SkeletonLine size="xl" className="w-72" />
        </div>
        <div className="mt-3 shrink-0 rounded-xl border border-input bg-card p-3 sm:p-4">
          <div className="min-h-16 py-1">
            <SkeletonLine className="w-1/2" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <SkeletonLine size="xs" className="w-20" />
            <Skeleton className="size-11 shrink-0 rounded-full pointer-fine:size-9" />
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}

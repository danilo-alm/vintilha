import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonIdentityMeta,
  SkeletonLine,
  SkeletonSection,
  SkeletonSegmented,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonIdentityMeta />
            <SkeletonBadge />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton size="sm" className="w-20" />
          </>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3 xl:sticky xl:top-16">
          <Card className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <SkeletonLine size="xs" className="w-16" />
                <SkeletonLine size="3xl" className="mt-1 w-44" />
                <SkeletonLine size="xs" className="mt-0.5 w-40" />
              </div>
              <SkeletonButton size="sm" className="w-24" />
            </div>
            <SkeletonStats
              count={3}
              className="mt-4 grid-cols-2 border-t border-divider pt-3 md:grid-cols-3 xl:grid-cols-1"
            />
          </Card>
          <Card className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <SkeletonLine className="w-28" />
              <SkeletonLine size="xs" className="w-20" />
            </div>
            <SkeletonStats count={2} className="mt-3 grid-cols-2" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-divider pt-3">
              <SkeletonLine size="xs" className="w-20" />
              <SkeletonBadge />
            </div>
          </Card>
        </div>
        <SkeletonSection
          className="mt-2 xl:mt-0"
          actions={<SkeletonButton size="sm" className="w-36" />}
        >
          <SkeletonSegmented
            className="mb-3"
            widths={["w-8", "w-14", "w-14", "w-20", "w-16"]}
          />
          <SkeletonLine size="xs" className="mb-2 w-32" />
          <SkeletonEntryList />
        </SkeletonSection>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-divider pt-3">
        <SkeletonLine size="xs" className="max-w-3xl min-w-0 flex-1 basis-64" />
        <SkeletonButton size="sm" className="w-24" />
      </div>
    </PageSkeleton>
  );
}

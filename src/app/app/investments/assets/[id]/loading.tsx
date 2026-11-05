import {
  PageSkeleton,
  SkeletonBadge,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
  SkeletonStats,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  const add = <SkeletonButton size="sm" className="w-24" />;
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonBadge />
            <SkeletonBadge className="w-20" />
            <SkeletonBadge className="w-16" />
            <SkeletonLine size="xs" className="w-8" />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-24" />
          </>
        }
      />
      <SkeletonPanel className="mb-3" icon>
        <SkeletonStats
          count={6}
          className="grid-cols-2 items-start sm:grid-cols-3 xl:grid-cols-6"
        />
        <div className="mt-3 border-t border-divider pt-2.5">
          <SkeletonLine size="xs" className="w-3/4" />
        </div>
      </SkeletonPanel>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={5} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
        </div>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows dense count={3} />
          </SkeletonPanel>
          <SkeletonPanel flush icon actions={add}>
            <SkeletonRows count={2} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

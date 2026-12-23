import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonPanel,
  SkeletonRows,
  SkeletonChart,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-44"
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-28" />
          </>
        }
      />
      <SkeletonAnchor lines={4} />
      <div className="mt-3 grid gap-3 lg:grid-cols-[7fr_5fr]">
        <SkeletonPanel>
          <SkeletonChart variant="area" />
        </SkeletonPanel>
        <SkeletonPanel>
          <SkeletonLine size="2xl" className="w-40" />
          <SkeletonRows
            dense
            meta={false}
            count={4}
            className="-mx-4 mt-3 border-t border-divider"
          />
        </SkeletonPanel>
      </div>
      <SkeletonPanel
        flush
        className="mt-3"
        actions={<SkeletonButton size="sm" className="w-32" />}
      >
        <SkeletonRows meter count={4} />
      </SkeletonPanel>
    </PageSkeleton>
  );
}

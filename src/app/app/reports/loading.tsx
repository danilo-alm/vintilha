import {
  PageSkeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonPanel,
  SkeletonSegmented,
  SkeletonStats,
  SkeletonTable,
} from "@/components/ui/page-skeleton";

/** The default tab, which builds a report from the filters above it. */
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <SkeletonSegmented
        className="mb-4"
        variant="tabs"
        widths={["w-14", "w-16", "w-20", "w-20"]}
      />
      <div className="mb-3 grid items-end gap-3 rounded-xl border border-divider bg-card p-3.5 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]">
        <SkeletonField />
        <SkeletonField label="w-10" />
        <SkeletonField label="w-10" />
        <SkeletonField />
        <SkeletonButton className="w-20" />
      </div>
      <div className="space-y-3">
        <SkeletonPanel actions={<SkeletonButton size="sm" className="w-28" />}>
          <SkeletonStats count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
        </SkeletonPanel>
        <div className="grid gap-3 lg:grid-cols-2">
          <SkeletonPanel flush>
            <SkeletonTable columns={2} />
          </SkeletonPanel>
          <SkeletonPanel flush>
            <SkeletonTable columns={2} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}

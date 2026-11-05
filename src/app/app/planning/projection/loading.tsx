import {
  PageSkeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonPlanningTabs,
  SkeletonRows,
  SkeletonSection,
  SkeletonTable,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <SkeletonPlanningTabs />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonPanel
        className="mt-3"
        flush
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <SkeletonField label="w-10" className="w-36" />
            <SkeletonButton className="w-20" />
          </div>
        }
      >
        <SkeletonTable columns={6} rows={3} minWidth="min-w-[44rem]" />
      </SkeletonPanel>
      <SkeletonSection actions={<SkeletonButton className="w-32" />}>
        <SkeletonPanel flush>
          <SkeletonRows count={2} />
        </SkeletonPanel>
      </SkeletonSection>
    </PageSkeleton>
  );
}
